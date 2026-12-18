import type { ApiRequestConfig } from './apiClient';
import { localTimeToString } from './adapters';
import type {
  ApiError,
  AuthSession,
  Id,
  RawCapdRecord,
  RawCapdSession,
  RawChatExchange,
  RawPatient,
  RawReservation,
  RawSurveyAnswer,
  RawSurveyQuestion,
} from '../types/domain';

interface SeedPatient extends RawPatient {
  patientId: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  sex: string;
  age: number;
  doctorId: string;
  doctorName: string;
}

interface SeedSession extends RawCapdSession {
  capdSessionId: string;
  sessionNumber: number;
  exchangeTime: string;
  dialysateConcentration: number;
  infusedFluidWeight: number;
  drainVolume: number;
  ultrafiltration: number;
}

interface SeedRecord extends RawCapdRecord {
  capdId: string;
  patientId: string;
  date: string;
  status: string;
  sessions: SeedSession[];
}

interface SeedData {
  patients: SeedPatient[];
  records: SeedRecord[];
}

interface MockSessionInput extends RawCapdSession {
  [key: string]: unknown;
}

interface MockPayload {
  email?: unknown;
  password?: unknown;
  licenseId?: unknown;
  date?: string;
  sessions?: MockSessionInput[];
  answers?: Array<{ questionId: Id; answer: string | number }>;
  userText?: string;
  [key: string]: unknown;
}

type MockParams = Record<string, string | number | undefined>;

const SESSION_KEY = 'capd_auth_session';
const OVERRIDES_KEY = 'capd_mock_record_overrides';
const SURVEY_ANSWERS_KEY = 'capd_mock_survey_answers';
const CHAT_HISTORY_KEY = 'capd_mock_chat_history';
const QUESTION_STATUS_KEY = 'capd_mock_question_statuses';
const PASSWORD = 'c*123456789';

const PATIENT_NAMES = ['김하늘', '이준서', '박서연', '최민준', '정다은', '윤지후', '한유진', '서지민', '강도윤', '임수아'];
let seedPromise: Promise<SeedData> | undefined;

const toPatientId = (sourceId: string = ''): string => String(sourceId).replace('_', '');
const csvRows = (text: string): Array<Record<string, string>> => {
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const keys = (header ?? '').split(',');
  return lines.map(line => Object.fromEntries(keys.map((key, index) => [key, line.split(',')[index] ?? ''])));
};

const getSession = (): AuthSession | null => {
  try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null') as AuthSession | null; } catch { return null; }
};
const getOverrides = (): Record<string, SeedRecord | null> => {
  try { return JSON.parse(localStorage.getItem(OVERRIDES_KEY) || '{}') as Record<string, SeedRecord | null>; } catch { return {}; }
};
const saveOverrides = (value: Record<string, SeedRecord | null>): void => localStorage.setItem(OVERRIDES_KEY, JSON.stringify(value));
const createError = (message: string, status = 400): ApiError => Object.assign(new Error(message), { status });
const number = (value: unknown): number => Number(value || 0);
const dateKeyAfter = (days: number): string => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
};
const getStoredObject = <T,>(key: string): Record<string, T> => {
  try { return JSON.parse(localStorage.getItem(key) || '{}') as Record<string, T>; } catch { return {}; }
};
const saveStoredObject = (key: string, value: unknown): void => localStorage.setItem(key, JSON.stringify(value));
const getDemoReservations = (patientId?: Id): RawReservation[] => ([
  { reservationId: `reservation-${patientId}-regular`, patientId, reservationDate: `${dateKeyAfter(7)}T10:30:00`, type: 'REGULAR_CHECKUP', doctorId: 'doctor-123456', doctorName: '담당 의사', status: 'confirmed' },
  { reservationId: `reservation-${patientId}-blood`, patientId, reservationDate: `${dateKeyAfter(21)}T14:00:00`, type: 'BLOOD_TEST_CONSULTATION', doctorId: 'doctor-123456', doctorName: '담당 의사', status: 'confirmed' },
  { reservationId: `reservation-${patientId}-tube`, patientId, reservationDate: `${dateKeyAfter(35)}T11:00:00`, type: 'DIALYSIS_TUBE_INSPECTION', doctorId: 'doctor-123456', doctorName: '담당 의사', status: 'confirmed' },
]);
const demoQuestions = (reservationId: Id): RawSurveyQuestion[] => ([
  { questionId: 101, reservationId, question: '최근 3일 안에 복통이나 배가 불편한 증상이 있었나요?', type: 'CHOICE', options: '["없음","가끔 있음","지속됨"]', questionReason: '복통의 빈도와 지속 여부를 확인하는 질문입니다.', status: 'APPROVED' },
  { questionId: 102, reservationId, question: '투석액이 평소보다 혼탁하게 보인 적이 있나요?', type: 'CHOICE', options: '["없음","한 번 있음","반복됨"]', questionReason: '투석액의 색이나 투명도 변화는 의료진에게 알려야 할 중요한 정보입니다.', status: 'APPROVED' },
  { questionId: 103, reservationId, question: '최근 발열 또는 오한이 있었나요?', type: 'CHOICE', options: '["없음","미열","38℃ 이상"]', questionReason: '감염 가능성을 확인하기 위한 질문입니다.', status: 'APPROVED' },
  { questionId: 104, reservationId, question: '평소보다 붓거나 체중이 급격히 늘었다고 느끼나요?', type: 'CHOICE', options: '["없음","조금 있음","뚜렷함"]', questionReason: '체액 변화 가능성을 확인하는 질문입니다.', status: 'APPROVED' },
  { questionId: 105, reservationId, question: '의료진에게 미리 전달하고 싶은 특이사항이 있다면 적어주세요.', type: 'TEXT', options: '[]', questionReason: '진료 전에 의료진에게 전달할 내용을 자유롭게 작성하는 항목입니다.', status: 'APPROVED' },
]);
const doctorDemoQuestions = (reservationId: Id): RawSurveyQuestion[] => {
  const statuses = getStoredObject<string>(QUESTION_STATUS_KEY);
  const questions = [
    { questionId: 201, reservationId, question: '최근 투석액의 색이나 투명도에 변화가 있었나요?', type: 'MULTIPLE_CHOICE', options: '["없음","약간 혼탁함","뚜렷하게 혼탁함"]', questionReason: '복막염 위험 신호를 조기에 확인하기 위해 추천된 문항입니다.', status: 'PENDING' },
    { questionId: 202, reservationId, question: '최근 일주일 동안 체중이 2kg 이상 증가한 적이 있나요?', type: 'YES_NO', options: '["예","아니오"]', questionReason: '체액 과다 가능성을 확인하기 위해 최근 체중 변화를 묻습니다.', status: 'PENDING' },
    { questionId: 203, reservationId, question: '최근 복통 또는 배액 시 불편감이 있었나요?', type: 'MULTIPLE_CHOICE', options: '["없음","가끔 있음","지속됨"]', questionReason: '복부 증상은 진료 전 의료진이 확인해야 할 핵심 정보입니다.', status: 'APPROVED' },
    { questionId: 204, reservationId, question: '최근 수면 상태는 어떠셨나요?', type: 'MULTIPLE_CHOICE', options: '["좋음","보통","나쁨"]', questionReason: '현재 예약 목적과 직접 관련성이 낮아 검토가 필요한 문항입니다.', status: 'REJECTED' },
  ];
  return questions.map(question => ({ ...question, status: statuses[String(question.questionId)] || question.status }));
};
const doctorDemoAnswers = (reservationId: Id, patientId?: Id): RawSurveyAnswer[] => ([
  { answerId: `answer-${reservationId}-201`, questionId: 201, patientId, question: '최근 투석액의 색이나 투명도에 변화가 있었나요?', answer: '없음', createdAt: `${dateKeyAfter(-1)}T09:15:00` },
  { answerId: `answer-${reservationId}-202`, questionId: 202, patientId, question: '최근 일주일 동안 체중이 2kg 이상 증가한 적이 있나요?', answer: '아니오', createdAt: `${dateKeyAfter(-1)}T09:15:00` },
  { answerId: `answer-${reservationId}-203`, questionId: 203, patientId, question: '최근 복통 또는 배액 시 불편감이 있었나요?', answer: '가끔 있음', createdAt: `${dateKeyAfter(-1)}T09:15:00` },
]);
const symptomReply = (text?: unknown): string => {
  const message = String(text || '').toLowerCase();
  const has = (...words: string[]): boolean => words.some(word => message.includes(word));
  if (has('혼탁', '뿌옇', '탁해')) return '투석액이 혼탁하게 보인다면 시간, 색 변화, 복통·발열 동반 여부를 기록해 담당 의료진에게 빠르게 알려주세요. 심한 복통, 38℃ 이상 발열, 오한이 함께 있으면 지체하지 말고 의료기관에 연락하세요.';
  if (has('배', '복통', '아파', '통증')) return '복부 불편감은 시작 시점, 위치, 강도와 함께 투석액 변화·발열 여부를 기록해 두면 도움이 됩니다. 통증이 심해지거나 구토, 발열, 혼탁한 투석액이 동반되면 즉시 의료기관에 연락하세요.';
  if (has('붓', '부종', '체중', '무거')) return '붓기나 체중 변화는 최근 체중, 소변량, 숨참 여부와 함께 기록해 주세요. 갑자기 숨이 차거나 가슴이 답답하고 체중이 빠르게 늘면 즉시 의료기관에 연락해야 합니다.';
  if (has('열', '오한', '발열')) return '체온을 측정해 기록하고, 오한·복통·혼탁한 투석액이 함께 있는지 확인해 주세요. 38℃ 이상의 발열 또는 증상 악화 시에는 담당 의료진이나 응급의료기관에 즉시 문의하세요.';
  return '말씀해주신 증상은 발생 시점, 지속 시간, 불편한 정도와 함께 기록해 의료진에게 전달하면 도움이 됩니다. 증상이 갑자기 심해지거나 호흡곤란, 심한 통증, 의식 저하가 있으면 즉시 119 또는 의료기관에 도움을 요청하세요.';
};

async function loadSeed(): Promise<SeedData> {
  if (seedPromise) return seedPromise;
  seedPromise = Promise.all([
    fetch('/mock-data/patients_index.json').then(response => response.json() as Promise<{ patients: Array<{ patient_id: string; sex: string; age: number }> }>),
    fetch('/mock-data/daily_records.csv').then(response => response.text()),
    fetch('/mock-data/exchange_sessions.csv').then(response => response.text()),
  ]).then(([patientIndex, dailyCsv, sessionCsv]) => {
    const patients = patientIndex.patients.map((item, index) => ({
      patientId: toPatientId(item.patient_id), userId: `user-${toPatientId(item.patient_id)}`,
      name: PATIENT_NAMES[index] ?? `환자 ${index + 1}`, email: toPatientId(item.patient_id), phone: `010-${String(1000 + index).slice(-4)}-${String(2000 + index).slice(-4)}`,
      sex: item.sex, age: item.age, doctorId: 'doctor-123456', doctorName: '담당 의사',
    }));
    const sessionsByRecord = new Map<string, SeedSession[]>();
    csvRows(sessionCsv).forEach(row => {
      const patientId = toPatientId(row.patient_id);
      const key = `${patientId}:${row.date}`;
      const list = sessionsByRecord.get(key) || [];
      list.push({
        capdSessionId: `session-${patientId}-${row.date}-${row.session_number}`,
        sessionNumber: number(row.session_number), exchangeTime: row.exchange_time,
        dialysateConcentration: number(row.dialysate_concentration_percent),
        infusedFluidWeight: number(row.infused_fluid_weight_g), drainVolume: number(row.drain_volume_g),
        ultrafiltration: number(row.ultrafiltration_g),
      });
      sessionsByRecord.set(key, list);
    });
    const records = csvRows(dailyCsv).map(row => {
      const patientId = toPatientId(row.patient_id);
      return {
        capdId: `capd-${patientId}-${row.date}`, patientId, date: row.date, status: 'SUBMITTED',
        cloudyDialysate: row.cloudy_dialysate === '1', urinationCount: number(row.urination_count),
        totalUltrafiltration: number(row.total_ultrafiltration_g), bodyWeight: number(row.body_weight_kg),
        bloodPressureSys: number(row.systolic_bp_mmhg), bloodPressureDia: number(row.diastolic_bp_mmhg),
        fastingBloodSugar: number(row.fasting_blood_sugar_mg_dl), note: row.active_event_types || '',
        sessions: sessionsByRecord.get(`${patientId}:${row.date}`) || [],
      };
    });
    return { patients, records };
  });
  return seedPromise;
}

const currentUser = async (): Promise<AuthSession['user']> => {
  const session = getSession();
  if (!session?.user) throw createError('로그인이 필요합니다.', 401);
  return session.user;
};
const recordForPayload = (payload: MockPayload, patientId: Id | undefined, existing: Partial<SeedRecord> = {}): SeedRecord => {
  const date = payload.date || existing.date || '';
  const sessions = (payload.sessions || existing.sessions || []).map((item, index) => ({
    capdSessionId: String(item.capdSessionId || `session-${patientId}-${date}-${item.sessionNumber ?? index + 1}`),
    sessionNumber: item.sessionNumber ?? index + 1, exchangeTime: localTimeToString(item.exchangeTime) || '00:00',
    dialysateConcentration: number(item.dialysateConcentration), infusedFluidWeight: number(item.infusedFluidWeight),
    drainVolume: number(item.drainVolume), ultrafiltration: number(item.drainVolume) - number(item.infusedFluidWeight),
  }));
  return { ...existing, ...(payload as Partial<SeedRecord>), capdId: existing.capdId || `capd-${patientId}-${date}`, patientId: String(patientId), date,
    status: existing.status || '', totalUltrafiltration: sessions.reduce((sum, item) => sum + item.ultrafiltration, 0), sessions };
};
const allRecords = async (patientId?: Id): Promise<SeedRecord[]> => {
  const seed = await loadSeed();
  const overrides = getOverrides();
  const base = seed.records.filter(item => item.patientId === patientId).map(item => overrides[item.capdId] || item);
  const additions = Object.values(overrides).filter((item): item is SeedRecord => Boolean(item) && item?.patientId === patientId && !seed.records.some(seedItem => seedItem.capdId === item?.capdId));
  return [...base, ...additions].filter((item): item is SeedRecord => Boolean(item));
};
const saveRecord = (record: SeedRecord): SeedRecord => { const values = getOverrides(); values[record.capdId] = record; saveOverrides(values); return record; };

export async function mockApiRequest(config: ApiRequestConfig): Promise<unknown> {
  const method = config.method || 'get';
  const url = config.url || '';
  const data = (config.data || {}) as MockPayload;
  const params = (config.params || {}) as MockParams;
  const normalizedMethod = method.toLowerCase();

  if (url === '/api/auths/patients/tokens' && normalizedMethod === 'post') {
    const seed = await loadSeed();
    const patient = seed.patients.find(item => item.patientId === String(data.email).trim());
    if (!patient || data.password !== PASSWORD) throw createError('아이디 또는 비밀번호가 올바르지 않습니다.', 401);
    return { accessToken: `mock-patient-${patient.patientId}`, expiresAt: Date.now() + 86400000, ...patient };
  }
  if (url === '/api/auths/doctors/tokens' && normalizedMethod === 'post') {
    if (String(data.licenseId).trim() !== '123456' || data.password !== PASSWORD) throw createError('의사번호 또는 비밀번호가 올바르지 않습니다.', 401);
    return { accessToken: 'mock-doctor-123456', expiresAt: Date.now() + 86400000, userId: 'doctor-user-123456', doctorId: 'doctor-123456', name: '담당 의사', licenseId: '123456' };
  }
  if (url.includes('/tokens') && normalizedMethod === 'delete') return null;
  if (url.includes('/tokens/refresh')) { const session = getSession(); return { accessToken: session?.accessToken || 'mock-token', expiresAt: Date.now() + 86400000 }; }

  const user = await currentUser();
  const seed = await loadSeed();
  const isDoctor = user.role === 'doctor';
  const patientId = user.patientId;

  if (url === '/api/patients/me') {
    const patient = seed.patients.find(item => item.patientId === patientId);
    if (!patient) throw createError('환자를 찾을 수 없습니다.', 404);
    return patient;
  }
  if (url === '/api/doctors/me') return { doctorId: 'doctor-123456', userId: 'doctor-user-123456', name: '담당 의사', licenseId: '123456', phone: '02-1234-5678' };
  if (url === '/api/doctors/patients' && normalizedMethod === 'get') return seed.patients;
  if (url.startsWith('/api/doctors/patients/') && !['/api/doctors/patients/phone', '/api/doctors/patients/name'].includes(url) && normalizedMethod === 'get') {
    const targetId = decodeURIComponent(url.split('/').pop() ?? '');
    return seed.patients.find(item => item.patientId === targetId) || createError('환자를 찾을 수 없습니다.', 404);
  }
  if (url === '/api/doctors/patients/phone') return seed.patients.find(item => item.phone === params.phone) || createError('환자를 찾을 수 없습니다.', 404);
  if (url === '/api/doctors/patients/name') return seed.patients.filter(item => item.name.includes(String(params.name || '')));

  const doctorRecordMatch = url.match(/^\/api\/capds\/doctor\/([^/]+)(?:\/(.+))?$/);
  if (doctorRecordMatch) {
    const targetId = decodeURIComponent(doctorRecordMatch[1] ?? '');
    const records = await allRecords(targetId);
    if (doctorRecordMatch[2] === 'date') return records.find(item => item.date === params.date) || createError('기록이 없습니다.', 404);
    if (doctorRecordMatch[2]) return records.find(item => item.capdId === decodeURIComponent(doctorRecordMatch[2])) || createError('기록이 없습니다.', 404);
    return records;
  }
  if (url === '/api/capds' && normalizedMethod === 'get') return allRecords(patientId);
  if (url === '/api/capds/date') { const record = (await allRecords(patientId)).find(item => item.date === params.date); if (!record) throw createError('기록이 없습니다.', 404); return record; }
  if (url === '/api/capds/temp' && normalizedMethod === 'get') { const record = (await allRecords(patientId)).find(item => item.date === params.date && item.status === 'TEMP'); if (!record) throw createError('임시 기록이 없습니다.', 404); return record; }
  if ((url === '/api/capds/temp' || url === '/api/capds/submit') && normalizedMethod === 'post') {
    const old = (await allRecords(patientId)).find(item => item.date === data.date);
    if (old?.status === 'SUBMITTED' && url === '/api/capds/submit') throw createError('이미 제출된 기록입니다.', 409);
    return saveRecord({ ...recordForPayload(data, patientId, old?.status === 'TEMP' ? old : {}), status: url.endsWith('/submit') ? 'SUBMITTED' : 'TEMP' });
  }
  if (url.match(/^\/api\/capds\/[^/]+$/)) {
    const capdId = decodeURIComponent(url.split('/').pop() ?? ''); const record = (await allRecords(patientId)).find(item => item.capdId === capdId);
    if (!record) throw createError('기록이 없습니다.', 404);
    if (normalizedMethod === 'get') return record;
    if (normalizedMethod === 'delete') { const values = getOverrides(); values[capdId] = null; saveOverrides(values); return null; }
    return saveRecord(recordForPayload(data, patientId, record));
  }
  if (url === '/api/capds/sessions') { const record = (await allRecords(patientId)).find(item => item.date === params.date); const session = record?.sessions.find(item => item.sessionNumber === number(params.sessionNumber)); if (!session) throw createError('교환 기록이 없습니다.', 404); return session; }
  if (url.match(/^\/api\/capds\/sessions\//)) {
    const sessionId = decodeURIComponent(url.split('/').pop() ?? ''); const records = await allRecords(patientId); const record = records.find(item => item.sessions.some(session => session.capdSessionId === sessionId)); if (!record) throw createError('교환 기록이 없습니다.', 404);
    if (normalizedMethod === 'delete') { record.sessions = record.sessions.filter(session => session.capdSessionId !== sessionId); return saveRecord(recordForPayload({}, patientId, record)); }
    const session = record.sessions.find(item => item.capdSessionId === sessionId); if (!session) throw createError('교환 기록이 없습니다.', 404); Object.assign(session, recordForPayload({ sessions: [{ ...session, ...data }] }, patientId, record).sessions[0]); saveRecord(recordForPayload({}, patientId, record)); return session;
  }
  if (url === '/api/reservations/patient') return getDemoReservations(patientId);
  if (url === '/api/reservations/doctor/date') return seed.patients.flatMap(item => getDemoReservations(item.patientId))
    .filter(reservation => reservation.reservationDate?.startsWith(String(params.date || '')));
  if (url === '/api/chat/patient' && normalizedMethod === 'get') return getStoredObject<RawChatExchange[]>(CHAT_HISTORY_KEY)[String(patientId)] || [];
  if (url === '/api/chat/patient' && normalizedMethod === 'post') {
    const allChats = getStoredObject<RawChatExchange[]>(CHAT_HISTORY_KEY);
    const chat = { chatId: `chat-${Date.now()}`, userText: data.userText || '', aiText: symptomReply(data.userText), createdAt: new Date().toISOString() };
    allChats[String(patientId)] = [...(allChats[String(patientId)] || []), chat];
    saveStoredObject(CHAT_HISTORY_KEY, allChats);
    return chat;
  }
  if (url.match(/^\/api\/surveys\/[^/]+\/patient\/questions$/)) {
    const reservationId = decodeURIComponent(url.split('/')[3] ?? '');
    const answers = getStoredObject<RawSurveyAnswer[]>(SURVEY_ANSWERS_KEY)[reservationId] || [];
    return demoQuestions(reservationId).map(question => {
      const answer = answers.find(item => Number(item.questionId) === question.questionId);
      return answer ? { ...question, answered: true, answer: answer.answer } : question;
    });
  }
  if (url.match(/^\/api\/surveys\/[^/]+\/patient\/answers$/)) {
    const reservationId = decodeURIComponent(url.split('/')[3] ?? '');
    return getStoredObject<RawSurveyAnswer[]>(SURVEY_ANSWERS_KEY)[reservationId] || [];
  }
  if (url.match(/^\/api\/surveys\/[^/]+\/answers$/) && normalizedMethod === 'post') {
    const reservationId = decodeURIComponent(url.split('/')[3] ?? '');
    const allAnswers = getStoredObject<RawSurveyAnswer[]>(SURVEY_ANSWERS_KEY);
    allAnswers[reservationId] = (data.answers || []).map((answer, index) => ({ answerId: `answer-${reservationId}-${answer.questionId}`, questionId: answer.questionId, patientId, answer: answer.answer, createdAt: new Date().toISOString(), id: index + 1 }));
    saveStoredObject(SURVEY_ANSWERS_KEY, allAnswers);
    return allAnswers[reservationId];
  }
  if (url.match(/^\/api\/surveys\/[^/]+\/answers$/) && normalizedMethod === 'get') {
    const reservationId = decodeURIComponent(url.split('/')[3] ?? '');
    return getStoredObject<RawSurveyAnswer[]>(SURVEY_ANSWERS_KEY)[reservationId] || doctorDemoAnswers(reservationId, patientId);
  }
  if (url.match(/^\/api\/surveys\/questions\/[^/]+\/explain$/)) {
    const questionId = Number(decodeURIComponent(url.split('/')[4] ?? ''));
    const question = demoQuestions('demo').find(item => item.questionId === questionId);
    return { explanation: question?.questionReason || '증상과 최근 변화를 의료진에게 알리기 위한 질문입니다.' };
  }
  if (url.match(/^\/api\/surveys\/[^/]+\/questions$/)) return doctorDemoQuestions(decodeURIComponent(url.split('/')[3] ?? ''));
  if (url.match(/^\/api\/surveys\/questions\/[^/]+\/(approve|reject|reset)$/)) {
    const questionActionMatch = url.match(/^\/api\/surveys\/questions\/([^/]+)\/(approve|reject|reset)$/);
    const questionId = questionActionMatch?.[1] ?? '';
    const action = questionActionMatch?.[2] ?? '';
    const statuses = getStoredObject<string>(QUESTION_STATUS_KEY);
    statuses[String(questionId)] = action === 'approve' ? 'APPROVED' : action === 'reject' ? 'REJECTED' : 'PENDING';
    saveStoredObject(QUESTION_STATUS_KEY, statuses);
    return { questionId: Number(questionId), status: statuses[String(questionId)] };
  }
  if (url === '/api/anomaly/' + patientId) return [];
  if (url.startsWith('/api/anomaly/')) return [];
  if (url.startsWith('/api/reports/')) return [];
  if (url.startsWith('/api/chat/')) return [];
  if (url.startsWith('/api/surveys/')) return [];
  if (url.startsWith('/api/users/')) return { message: '목업 환경에서 처리되었습니다.' };
  if (isDoctor) return [];
  throw createError(`목업 API가 아직 지원하지 않는 요청입니다: ${url}`, 404);
}

export const MOCK_ACCOUNTS = { doctor: { id: '123456', password: PASSWORD }, patient: { id: 'patient001', password: PASSWORD } };
