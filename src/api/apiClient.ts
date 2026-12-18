import axios, {
  type AxiosError,
  type AxiosRequestConfig,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import type {
  ApiError,
  ApiPayload,
  AuthSession,
  Id,
  RawAnomaly,
  RawCapdRecord,
  RawCapdSession,
  RawChatExchange,
  RawDoctor,
  RawPatient,
  RawReport,
  RawReservation,
  RawSurveyAnswer,
  RawSurveyQuestion,
  Role,
  TokenResponse,
} from '../types/domain';

export interface ApiRequestConfig extends AxiosRequestConfig {
  skipAuthRefresh?: boolean;
  dedupe?: boolean;
  _retry?: boolean;
}

interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
}

interface ApiErrorBody {
  message?: string;
  [key: string]: unknown;
}

import { API_BASE_URL, ENDPOINTS } from './endpoints';
import { mockApiRequest } from './mockApi';

const AUTH_STORAGE_KEY = 'capd_auth_session';

export const getStoredSession = (): AuthSession | null => {
  try {
    const rawSession = localStorage.getItem(AUTH_STORAGE_KEY);
    return rawSession ? (JSON.parse(rawSession) as AuthSession) : null;
  } catch {
    return null;
  }
};

export const saveStoredSession = (session: AuthSession): void => {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
};

export const clearStoredSession = (): void => {
  localStorage.removeItem(AUTH_STORAGE_KEY);
};

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

const refreshClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

let refreshRequest: Promise<AuthSession | null> | null = null;
const pendingGetRequests = new Map<string, Promise<unknown>>();

const getRefreshEndpoint = (role: Role): string => (
  role === 'doctor' ? ENDPOINTS.auth.doctorTokenRefresh : ENDPOINTS.auth.patientTokenRefresh
);

const updateStoredAccessToken = (tokenData: TokenResponse = {}): AuthSession | null => {
  const session = getStoredSession();
  const accessToken = tokenData.accessToken;

  if (!session || !accessToken) return null;

  const expiresAt = tokenData.expirationTime ?? tokenData.expiresAt ?? session.expiresAt;
  const nextSession: AuthSession = {
    ...session,
    accessToken,
    expiresAt,
    issuedAt: Date.now(),
    user: {
      ...session.user,
      expiresAt,
    },
  };

  saveStoredSession(nextSession);
  window.dispatchEvent(new CustomEvent('capd:access-token-refreshed', { detail: nextSession }));

  return nextSession;
};

const refreshAccessToken = async (role: Role): Promise<AuthSession | null> => {
  if (!refreshRequest) {
    // refreshToken은 HttpOnly Cookie에 있으므로 body 없이 요청하고, 브라우저가 쿠키를 자동 첨부합니다.
    refreshRequest = refreshClient
      .post<ApiEnvelope<TokenResponse> | TokenResponse>(getRefreshEndpoint(role))
      .then(response => updateStoredAccessToken(unwrap<TokenResponse>(response)))
      .finally(() => {
        refreshRequest = null;
      });
  }

  return refreshRequest;
};

apiClient.interceptors.request.use((config) => {
  const session = getStoredSession();
  const token = session?.accessToken;

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

apiClient.interceptors.response.use(
  response => response,
  async (error: AxiosError<ApiErrorBody>) => {
    const originalRequest = error.config as (InternalAxiosRequestConfig & ApiRequestConfig) | undefined;
    const session = getStoredSession();
    const status = error.response?.status;
    const canRefresh = (
      // 백엔드는 만료된 accessToken에 401 대신 403을 줄 수 있어 두 상태 모두 refresh 대상으로 봅니다.
      (status === 401 || status === 403) &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.skipAuthRefresh &&
      session?.role
    );

    if (!canRefresh) {
      throw error;
    }

    originalRequest._retry = true;

    try {
      // Access Token이 만료되면 refresh API로 새 accessToken을 받고 원래 요청을 한 번 재시도합니다.
      const nextSession = await refreshAccessToken(session.role);

      if (!nextSession?.accessToken) {
        throw new Error('새 accessToken을 발급받지 못했습니다.');
      }

      originalRequest.headers = originalRequest.headers || {};
      originalRequest.headers.Authorization = `Bearer ${nextSession.accessToken}`;

      return apiClient(originalRequest);
    } catch (refreshError) {
      const refreshStatus = axios.isAxiosError<ApiErrorBody>(refreshError) ? refreshError.response?.status : undefined;
      window.dispatchEvent(new CustomEvent('capd:auth-expired', {
        detail: {
          reason: refreshStatus === 401 ? 'concurrent-login' : 'auth-expired',
          message: refreshStatus === 401
            ? '다른 곳에서 로그인했습니다.\n확인을 누르면 로그아웃됩니다.'
            : '로그인 시간이 만료되었습니다.\n다시 로그인해주세요.',
        },
      }));
      throw refreshError;
    }
  },
);

const unwrap = <T,>(response: AxiosResponse<ApiEnvelope<T> | T>): T => {
  const body = response.data;

  if (body && typeof body === 'object' && 'success' in body) {
    if (!body.success) {
      throw new Error(body.message || '요청 처리에 실패했습니다.');
    }

    return (body as ApiEnvelope<T>).data;
  }

  return body as T;
};

const stableStringify = (value: unknown): string => {
  if (!value || typeof value !== 'object') return String(value ?? '');
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;

  return Object.keys(value)
    .sort()
    .map(key => `${key}:${stableStringify((value as Record<string, unknown>)[key])}`)
    .join('|');
};

const createGetRequestKey = (config: ApiRequestConfig = {}): string | null => {
  const method = String(config.method || 'get').toLowerCase();
  if (method !== 'get' || config.dedupe === false) return null;

  return [
    method,
    config.baseURL || API_BASE_URL,
    config.url || '',
    stableStringify(config.params),
  ].join('::');
};

export const apiRequest = async <T,>(config: ApiRequestConfig): Promise<T> => {
  if (import.meta.env.VITE_USE_MOCK_API !== 'false') {
    return mockApiRequest(config) as Promise<T>;
  }
  const requestKey = createGetRequestKey(config);

  if (requestKey && pendingGetRequests.has(requestKey)) {
    return pendingGetRequests.get(requestKey) as Promise<T>;
  }

  const request = (async () => {
    try {
      const response = await apiClient<ApiEnvelope<T> | T>(config);
      return unwrap<T>(response);
    } catch (error) {
      const axiosError = axios.isAxiosError<ApiErrorBody>(error) ? error : null;
      const message = axiosError?.response?.data?.message || (error instanceof Error ? error.message : '') || '서버 요청 중 오류가 발생했습니다.';
      const apiError = new Error(message) as ApiError;
      apiError.status = axiosError?.response?.status;
      apiError.data = axiosError?.response?.data;
      throw apiError;
    } finally {
      if (requestKey) {
        pendingGetRequests.delete(requestKey);
      }
    }
  })();

  if (requestKey) {
    pendingGetRequests.set(requestKey, request as Promise<unknown>);
  }

  return request;
};


export const authApi = {
  loginPatient: (payload: ApiPayload): Promise<TokenResponse> => apiRequest({
    method: 'post',
    url: ENDPOINTS.auth.patientTokens,
    data: payload,
    skipAuthRefresh: true,
  }),
  loginDoctor: (payload: ApiPayload): Promise<TokenResponse> => apiRequest({
    method: 'post',
    url: ENDPOINTS.auth.doctorTokens,
    data: payload,
    skipAuthRefresh: true,
  }),
  logoutPatient: (): Promise<unknown> => apiRequest({
    method: 'delete',
    url: ENDPOINTS.auth.patientTokens,
    skipAuthRefresh: true,
  }),
  logoutDoctor: (): Promise<unknown> => apiRequest({
    method: 'delete',
    url: ENDPOINTS.auth.doctorTokens,
    skipAuthRefresh: true,
  }),
  refreshPatient: (): Promise<TokenResponse> => apiRequest({
    method: 'post',
    url: ENDPOINTS.auth.patientTokenRefresh,
    skipAuthRefresh: true,
  }),
  refreshDoctor: (): Promise<TokenResponse> => apiRequest({
    method: 'post',
    url: ENDPOINTS.auth.doctorTokenRefresh,
    skipAuthRefresh: true,
  }),
};

export const userApi = {
  resetPassword: (payload: ApiPayload): Promise<unknown> => apiRequest({
    method: 'post',
    url: ENDPOINTS.users.passwordReset,
    data: payload,
    skipAuthRefresh: true,
  }),
  changePassword: (payload: ApiPayload): Promise<unknown> => apiRequest({
    method: 'put',
    url: ENDPOINTS.users.password,
    data: payload,
  }),
  sendEmailVerification: (payload: ApiPayload): Promise<unknown> => apiRequest({
    method: 'post',
    url: ENDPOINTS.users.emailVerification,
    data: payload,
    skipAuthRefresh: true,
  }),
  verifyEmailCode: (payload: ApiPayload): Promise<unknown> => apiRequest({
    method: 'post',
    url: ENDPOINTS.users.emailVerify,
    data: payload,
    skipAuthRefresh: true,
  }),
};

export const patientApi = {
  signUp: (payload: ApiPayload): Promise<unknown> => apiRequest({ method: 'post', url: ENDPOINTS.patients.root, data: payload }),
  getMe: (): Promise<RawPatient> => apiRequest({ method: 'get', url: ENDPOINTS.patients.me }),
  deleteMe: (): Promise<unknown> => apiRequest({ method: 'delete', url: ENDPOINTS.patients.me }),
};

export const doctorApi = {
  signUp: (payload: ApiPayload): Promise<unknown> => apiRequest({ method: 'post', url: ENDPOINTS.doctors.root, data: payload }),
  getMe: (): Promise<RawDoctor> => apiRequest({ method: 'get', url: ENDPOINTS.doctors.me }),
  deleteMe: (): Promise<unknown> => apiRequest({ method: 'delete', url: ENDPOINTS.doctors.me }),
  getPatients: (): Promise<RawPatient[]> => apiRequest({ method: 'get', url: ENDPOINTS.doctors.patients }),
  registerPatient: (payload: ApiPayload): Promise<unknown> => apiRequest({ method: 'post', url: ENDPOINTS.doctors.patients, data: payload }),
  getPatientProfile: (patientId: Id): Promise<RawPatient> => apiRequest({ method: 'get', url: ENDPOINTS.doctors.patientById(patientId) }),
  getPatientByPhone: (phone: string): Promise<RawPatient> => apiRequest({ method: 'get', url: ENDPOINTS.doctors.patientByPhone, params: { phone } }),
  searchPatientsByName: (name: string): Promise<RawPatient[]> => apiRequest({ method: 'get', url: ENDPOINTS.doctors.patientsByName, params: { name } }),
};

export const capdApi = {
  getMine: (): Promise<RawCapdRecord[]> => apiRequest({ method: 'get', url: ENDPOINTS.capds.root }),
  getMineByDate: (date: string): Promise<RawCapdRecord> => apiRequest({ method: 'get', url: ENDPOINTS.capds.byDate, params: { date } }),
  getTemp: (date: string): Promise<RawCapdRecord> => apiRequest({ method: 'get', url: ENDPOINTS.capds.temp, params: { date } }),
  saveTemp: (payload: ApiPayload): Promise<RawCapdRecord> => apiRequest({ method: 'post', url: ENDPOINTS.capds.temp, data: payload }),
  submit: (payload: ApiPayload): Promise<RawCapdRecord> => apiRequest({ method: 'post', url: ENDPOINTS.capds.submit, data: payload }),
  getById: (capdId: Id): Promise<RawCapdRecord> => apiRequest({ method: 'get', url: ENDPOINTS.capds.byId(capdId) }),
  updateCommon: (capdId: Id, payload: ApiPayload): Promise<RawCapdRecord> => apiRequest({ method: 'put', url: ENDPOINTS.capds.byId(capdId), data: payload }),
  deleteCommon: (capdId: Id): Promise<unknown> => apiRequest({ method: 'delete', url: ENDPOINTS.capds.byId(capdId) }),
  getSession: ({ date, sessionNumber }: { date: string; sessionNumber: number | string }): Promise<RawCapdSession> => apiRequest({
    method: 'get',
    url: ENDPOINTS.capds.sessions,
    params: { date, sessionNumber },
  }),
  updateSession: (sessionId: Id, payload: ApiPayload): Promise<RawCapdSession> => apiRequest({ method: 'put', url: ENDPOINTS.capds.sessionById(sessionId), data: payload }),
  deleteSession: (sessionId: Id): Promise<unknown> => apiRequest({ method: 'delete', url: ENDPOINTS.capds.sessionById(sessionId) }),
  getDoctorRecords: (patientId: Id): Promise<RawCapdRecord[]> => apiRequest({ method: 'get', url: ENDPOINTS.capds.doctorAll(patientId) }),
  getDoctorRecordById: (patientId: Id, capdId: Id): Promise<RawCapdRecord> => apiRequest({ method: 'get', url: ENDPOINTS.capds.doctorById(patientId, capdId) }),
  getDoctorRecordByDate: (patientId: Id, date: string): Promise<RawCapdRecord> => apiRequest({
    method: 'get',
    url: ENDPOINTS.capds.doctorByDate(patientId),
    params: { date },
  }),
};

export const reservationApi = {
  create: (payload: ApiPayload): Promise<RawReservation> => apiRequest({ method: 'post', url: ENDPOINTS.reservations.root, data: payload }),
  getMine: (): Promise<RawReservation[]> => apiRequest({ method: 'get', url: ENDPOINTS.reservations.patient }),
  getDoctorByDate: (date: string): Promise<RawReservation[]> => apiRequest({ method: 'get', url: ENDPOINTS.reservations.doctorByDate, params: { date } }),
  delete: (reservationId: Id): Promise<unknown> => apiRequest({ method: 'delete', url: ENDPOINTS.reservations.byId(reservationId) }),
};

export const surveyApi = {
  getDoctorQuestions: (reservationId: Id): Promise<RawSurveyQuestion[]> => apiRequest({ method: 'get', url: ENDPOINTS.surveys.doctorQuestions(reservationId) }),
  createQuestion: (reservationId: Id, payload?: ApiPayload): Promise<unknown> => apiRequest({ method: 'post', url: ENDPOINTS.surveys.doctorQuestions(reservationId), data: payload }),
  createManualQuestion: (reservationId: Id, payload: ApiPayload): Promise<unknown> => apiRequest({ method: 'post', url: ENDPOINTS.surveys.doctorManualQuestions(reservationId), data: payload }),
  getDoctorAnswers: (reservationId: Id): Promise<RawSurveyAnswer[]> => apiRequest({ method: 'get', url: ENDPOINTS.surveys.answers(reservationId) }),
  getPatientAnswers: (reservationId: Id): Promise<RawSurveyAnswer[]> => apiRequest({ method: 'get', url: ENDPOINTS.surveys.patientAnswers(reservationId) }),
  getPatientAnswer: (answerId: Id): Promise<RawSurveyAnswer> => apiRequest({ method: 'get', url: ENDPOINTS.surveys.patientAnswer(answerId) }),
  submitAnswers: (reservationId: Id, payload: ApiPayload): Promise<RawSurveyAnswer[]> => apiRequest({ method: 'post', url: ENDPOINTS.surveys.answers(reservationId), data: payload }),
  explainQuestion: (questionId: Id): Promise<{ explanation?: string }> => apiRequest({ method: 'post', url: ENDPOINTS.surveys.explain(questionId) }),
  approveQuestion: (questionId: Id): Promise<unknown> => apiRequest({ method: 'patch', url: ENDPOINTS.surveys.approve(questionId) }),
  rejectQuestion: (questionId: Id): Promise<unknown> => apiRequest({ method: 'patch', url: ENDPOINTS.surveys.reject(questionId) }),
  resetQuestion: (questionId: Id): Promise<unknown> => apiRequest({ method: 'patch', url: ENDPOINTS.surveys.reset(questionId) }),
  getPatientQuestions: (reservationId: Id): Promise<RawSurveyQuestion[]> => apiRequest({ method: 'get', url: ENDPOINTS.surveys.patientQuestions(reservationId) }),
};

export const chatApi = {
  getPatientHistory: (): Promise<RawChatExchange[]> => apiRequest({ method: 'get', url: ENDPOINTS.chat.patient }),
  sendPatientMessage: (payload: ApiPayload): Promise<RawChatExchange> => apiRequest({ method: 'post', url: ENDPOINTS.chat.patient, data: payload }),
  getDoctorHistory: (): Promise<RawChatExchange[]> => apiRequest({ method: 'get', url: ENDPOINTS.chat.doctor }),
  sendDoctorMessage: (patientId: Id, payload: ApiPayload): Promise<RawChatExchange> => apiRequest({ method: 'post', url: ENDPOINTS.chat.doctorPatient(patientId), data: payload }),
};

export const reportApi = {
  getReports: (patientId: Id): Promise<RawReport[]> => apiRequest({ method: 'get', url: ENDPOINTS.reports.patient(patientId) }),
  generate: (patientId: Id, payload: ApiPayload): Promise<RawReport> => apiRequest({ method: 'post', url: ENDPOINTS.reports.patient(patientId), data: payload }),
  createPdf: (reportId: Id): Promise<unknown> => apiRequest({ method: 'post', url: ENDPOINTS.reports.pdf(reportId) }),
  getPdfUrl: (reportId: Id): Promise<unknown> => apiRequest({ method: 'get', url: ENDPOINTS.reports.pdf(reportId) }),
};

export const anomalyApi = {
  getResults: (patientId: Id): Promise<RawAnomaly[]> => apiRequest({ method: 'get', url: ENDPOINTS.anomaly.patient(patientId) }),
  analyze: (patientId: Id, date: string): Promise<RawAnomaly> => apiRequest({ method: 'post', url: ENDPOINTS.anomaly.analyze(patientId), params: { date } }),
};

export { AUTH_STORAGE_KEY };
