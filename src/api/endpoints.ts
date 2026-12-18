import type { Id } from '../types/domain';

const withPathParams = (path: string, params: Record<string, Id> = {}): string => (
  Object.entries(params).reduce(
    (resolvedPath, [key, value]) => resolvedPath.replace(`{${key}}`, encodeURIComponent(String(value))),
    path,
  )
);

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://api.capd.site';

export const ENDPOINTS = {
  auth: {
    patientTokens: '/api/auths/patients/tokens',
    patientTokenRefresh: '/api/auths/patients/tokens/refresh',
    doctorTokens: '/api/auths/doctors/tokens',
    doctorTokenRefresh: '/api/auths/doctors/tokens/refresh',
  },
  users: {
    password: '/api/users/password',
    passwordReset: '/api/users/password/reset',
    emailVerification: '/api/users/email/verification',
    emailVerify: '/api/users/email/verify',
  },
  patients: {
    root: '/api/patients',
    me: '/api/patients/me',
  },
  doctors: {
    root: '/api/doctors',
    me: '/api/doctors/me',
    patients: '/api/doctors/patients',
    patientById: (patientId: Id) => withPathParams('/api/doctors/patients/{patientId}', { patientId }),
    patientByPhone: '/api/doctors/patients/phone',
    patientsByName: '/api/doctors/patients/name',
  },
  capds: {
    root: '/api/capds',
    byId: (capdId: Id) => withPathParams('/api/capds/{capdId}', { capdId }),
    byDate: '/api/capds/date',
    temp: '/api/capds/temp',
    submit: '/api/capds/submit',
    sessions: '/api/capds/sessions',
    sessionById: (sessionId: Id) => withPathParams('/api/capds/sessions/{sessionId}', { sessionId }),
    doctorAll: (patientId: Id) => withPathParams('/api/capds/doctor/{patientId}', { patientId }),
    doctorById: (patientId: Id, capdId: Id) => withPathParams('/api/capds/doctor/{patientId}/{capdId}', { patientId, capdId }),
    doctorByDate: (patientId: Id) => withPathParams('/api/capds/doctor/{patientId}/date', { patientId }),
  },
  reservations: {
    root: '/api/reservations',
    patient: '/api/reservations/patient',
    doctorByDate: '/api/reservations/doctor/date',
    byId: (reservationId: Id) => withPathParams('/api/reservations/{reservationId}', { reservationId }),
  },
  surveys: {
    doctorQuestions: (reservationId: Id) => withPathParams('/api/surveys/{reservationId}/questions', { reservationId }),
    doctorManualQuestions: (reservationId: Id) => withPathParams('/api/surveys/{reservationId}/questions/manual', { reservationId }),
    patientQuestions: (reservationId: Id) => withPathParams('/api/surveys/{reservationId}/patient/questions', { reservationId }),
    answers: (reservationId: Id) => withPathParams('/api/surveys/{reservationId}/answers', { reservationId }),
    patientAnswers: (reservationId: Id) => withPathParams('/api/surveys/{reservationId}/patient/answers', { reservationId }),
    patientAnswer: (answerId: Id) => withPathParams('/api/surveys/answers/{answerId}/patient', { answerId }),
    explain: (questionId: Id) => withPathParams('/api/surveys/questions/{questionId}/explain', { questionId }),
    approve: (questionId: Id) => withPathParams('/api/surveys/questions/{questionId}/approve', { questionId }),
    reject: (questionId: Id) => withPathParams('/api/surveys/questions/{questionId}/reject', { questionId }),
    reset: (questionId: Id) => withPathParams('/api/surveys/questions/{questionId}/reset', { questionId }),
  },
  chat: {
    patient: '/api/chat/patient',
    doctor: '/api/chat/doctor',
    doctorPatient: (patientId: Id) => withPathParams('/api/chat/doctor/{patientId}', { patientId }),
  },
  reports: {
    patient: (patientId: Id) => withPathParams('/api/reports/{patientId}', { patientId }),
    pdf: (reportId: Id) => withPathParams('/api/reports/{reportId}/pdf', { reportId }),
  },
  anomaly: {
    patient: (patientId: Id) => withPathParams('/api/anomaly/{patientId}', { patientId }),
    analyze: (patientId: Id) => withPathParams('/api/anomaly/{patientId}/analyze', { patientId }),
  },
};

export default ENDPOINTS;
