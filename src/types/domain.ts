export type Role = 'patient' | 'doctor';
export type Id = string | number;
export type DateLike = string | number | Date;
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };
export type UnknownRecord = Record<string, unknown>;
export type ApiPayload = Record<string, unknown>;

export interface AuthUser {
  role: Role;
  userId?: Id;
  patientId?: Id;
  doctorId?: Id;
  name?: string;
  expiresAt?: string | number;
}

export interface AuthSession {
  role: Role;
  accessToken: string;
  expiresAt?: string | number;
  user: AuthUser;
  issuedAt?: number;
}

export interface TokenResponse {
  accessToken?: string;
  expiresAt?: string | number;
  expirationTime?: string | number;
  userId?: Id;
  patientId?: Id;
  doctorId?: Id;
  name?: string;
  licenseId?: string;
  email?: string;
  phone?: string;
  sex?: string;
  age?: number | string;
}

export interface RawDoctorRef {
  doctorId?: Id;
  id?: Id;
  userId?: Id;
  doctorName?: string;
  name?: string;
  userName?: string;
  email?: string;
  phone?: string;
  role?: string;
  licenseId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface RawPatient {
  patientId?: Id;
  userId?: Id;
  doctorId?: Id;
  assignedDoctorId?: Id;
  primaryDoctorId?: Id;
  doctorUserId?: Id;
  assignedDoctorUserId?: Id;
  primaryDoctorUserId?: Id;
  doctorName?: string;
  assignedDoctorName?: string;
  primaryDoctorName?: string;
  doctorUserName?: string;
  assignedDoctorUserName?: string;
  primaryDoctorUserName?: string;
  doctor?: RawDoctorRef | boolean;
  assignedDoctor?: RawDoctorRef;
  primaryDoctor?: RawDoctorRef;
  doctorInfo?: RawDoctorRef;
  assignedDoctorInfo?: RawDoctorRef;
  primaryDoctorInfo?: RawDoctorRef;
  careDoctor?: RawDoctorRef;
  managerDoctor?: RawDoctorRef;
  registeredDoctor?: RawDoctorRef | boolean;
  medicalStaff?: RawDoctorRef;
  physician?: RawDoctorRef;
  hasAssignedDoctor?: boolean;
  hasDoctor?: boolean;
  doctorAssigned?: boolean;
  isDoctorAssigned?: boolean;
  isAssigned?: boolean;
  assigned?: boolean;
  hasPrimaryDoctor?: boolean;
  name?: string;
  patientName?: string;
  email?: string;
  phone?: string;
  sex?: string;
  age?: number | string;
  role?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Patient {
  id?: Id;
  patientId?: Id;
  userId?: Id;
  doctorId?: Id;
  doctorName: string;
  hasAssignedDoctor: boolean;
  name: string;
  email: string;
  phone: string;
  sex: string;
  age: number | string;
  role?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type RawDoctor = RawDoctorRef;

export interface Doctor {
  id?: Id;
  doctorId?: Id;
  userId?: Id;
  name: string;
  email: string;
  phone: string;
  role?: string;
  licenseId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface LocalTime {
  hour?: number;
  minute?: number;
  second?: number;
}

export interface RawCapdSession {
  capdSessionId?: Id;
  sessionNumber?: number;
  exchangeTime?: string | LocalTime;
  dialysateConcentration?: number | string;
  infusedFluidWeight?: number | string;
  drainVolume?: number | string;
  ultrafiltration?: number | string;
}

export interface CapdSession {
  id?: Id;
  capdSessionId?: Id;
  sessionNumber: number;
  time: string;
  exchangeTime: string;
  concentration: string;
  dialysateConcentration: number;
  infused: number;
  infusedFluidWeight: number;
  drained: number;
  drainVolume: number;
  uf: number;
  ultrafiltration: number;
}

export interface RawCapdRecord {
  capdId?: Id;
  patientId?: Id;
  date?: string;
  cloudyDialysate?: boolean;
  urinationCount?: number | string;
  totalUltrafiltration?: number | string;
  bodyWeight?: number | string;
  bloodPressureSys?: number | string;
  bloodPressureDia?: number | string;
  fastingBloodSugar?: number | string;
  note?: string;
  status?: string;
  sessions?: RawCapdSession[];
}

export interface CapdRecord {
  id?: Id;
  capdId?: Id;
  date: string;
  displayDate: string;
  cloudyDialysate: boolean;
  turbidity: string;
  urineCount: number | string;
  urinationCount: number | string;
  totalUf: number;
  uf: number;
  weight: number | string;
  bodyWeight: number | string;
  bpSystolic: number | string;
  bpDiastolic: number | string;
  bloodPressureSys: number | string;
  bloodPressureDia: number | string;
  bp: string;
  fbs: number | string;
  fastingBloodSugar: number | string;
  memo: string;
  note: string;
  status: string;
  exchanges: CapdSession[];
  sessions: CapdSession[];
}

export interface CapdDailyInfoInput {
  turbidity?: string;
  cloudyDialysate?: boolean;
  urineCount?: number | string;
  urinationCount?: number | string;
  weight?: number | string;
  bodyWeight?: number | string;
  bpSystolic?: number | string;
  bloodPressureSys?: number | string;
  bpDiastolic?: number | string;
  bloodPressureDia?: number | string;
  fbs?: number | string;
  fastingBloodSugar?: number | string;
  memo?: string;
  note?: string;
}

export interface CapdExchangeInput {
  capdSessionId?: Id;
  sessionNumber?: number;
  time?: string;
  exchangeTime?: string;
  drained?: number | string;
  drainVolume?: number | string;
  concentration?: number | string;
  dialysateConcentration?: number | string;
  infused?: number | string;
  infusedFluidWeight?: number | string;
}

export interface CapdPayload {
  date: string;
  cloudyDialysate: boolean;
  urinationCount: number;
  bodyWeight: number;
  bloodPressureSys: number;
  bloodPressureDia: number;
  fastingBloodSugar: number;
  note: string;
  sessions: Array<{
    sessionNumber: number;
    exchangeTime: string;
    drainVolume: number;
    dialysateConcentration: number;
    infusedFluidWeight: number;
  }>;
  [key: string]: unknown;
}

export interface RawReservation {
  reservationId?: Id;
  patientId?: Id;
  patientName?: string;
  doctorId?: Id;
  doctorName?: string;
  phone?: string;
  reservationDate?: string;
  type?: string;
  status?: string;
}

export interface Reservation {
  id?: Id;
  reservationId?: Id;
  patientId?: Id;
  patientName: string;
  doctorId?: Id;
  doctorName: string;
  phone: string;
  reservationDate?: string;
  date: string;
  time: string;
  dateTime: string | null;
  type: string;
  typeCode: string;
  status: string;
}

export type QuestionStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | (string & {});

export interface RawSurveyQuestion {
  questionId?: Id;
  reservationId?: Id;
  reservationDate?: string;
  patientId?: Id;
  patientName?: string;
  question?: string;
  type?: string;
  options?: string | string[];
  answered?: boolean;
  answer?: string | number;
  questionReason?: string;
  reason?: string;
  description?: string;
  explanation?: string;
  explain?: string;
  helpText?: string;
  questionHelp?: string;
  status?: string;
  createdAt?: string;
}

export interface SurveyQuestion {
  id?: Id;
  questionId?: Id;
  reservationId?: Id;
  reservationDate?: string;
  patientId?: Id;
  patientName?: string;
  text: string;
  question: string;
  type: string;
  options: string[];
  answered: boolean;
  answer: string | number;
  reason: string;
  questionReason: string;
  description: string;
  explanation: string;
  status: QuestionStatus;
  createdAt?: string | null;
}

export interface RawSurveyAnswer {
  id?: Id;
  answerId?: Id;
  questionId?: Id;
  surveyQuestionId?: Id;
  patientId?: Id;
  patientName?: string;
  question?: string | { questionId?: Id; id?: Id; question?: string };
  surveyQuestion?: { questionId?: Id; id?: Id; question?: string };
  questionText?: string;
  answer?: string | number;
  content?: string | number;
  response?: string | number;
  value?: string | number;
  createdAt?: string;
}

export interface SurveyAnswer {
  id?: Id;
  answerId?: Id;
  questionId?: Id;
  patientId?: Id;
  patientName?: string;
  question: string;
  answer: string | number;
  createdAt?: string | null;
}

export interface RawChatExchange {
  chatId?: Id;
  displayOrder?: number;
  userText?: string;
  aiText?: string;
  createdAt?: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  createdAt?: string | null;
}

export interface RawReport {
  reportId?: Id;
  startDate?: string;
  endDate?: string;
  doctorId?: Id;
  doctorName?: string;
  patientId?: Id;
  patientName?: string;
  docSaveLocation?: string;
  anomalySummary?: string;
  docSummary?: string;
  weightSummary?: string;
  bpSummary?: string;
  bloodSugarSummary?: string;
  ufSummary?: string;
}

export interface ReportVital {
  label: string;
  value: string;
  status: string;
}

export interface AiReport {
  id?: Id;
  reportId?: Id;
  title: string;
  period: string;
  doctorId?: Id;
  doctorName: string;
  patientId?: Id;
  patientName: string;
  startDate?: string;
  endDate?: string;
  docSaveLocation?: string;
  riskLevel: string;
  anomalySummary?: string;
  summary: string;
  vitals: ReportVital[];
  analysis: string[];
  recommendation: string;
}

export interface AnomalyCause {
  feature?: string;
  name?: string;
  direction?: string;
  impact_score?: number | string;
  impactScore?: number | string;
}

export interface RawAnomaly {
  anomalyId?: Id;
  analysisDate?: string;
  riskLevel?: number | string;
  anomalyScore?: number | string;
  statusMessage?: string;
  topCauses?: string | AnomalyCause[];
}

export interface AnomalyResult {
  id?: Id;
  anomalyId?: Id;
  analysisDate?: string;
  riskLevel?: number | string;
  anomalyScore?: number | string;
  statusMessage: string;
  topCauses: AnomalyCause[];
}

export interface ApiError extends Error {
  status?: number;
  data?: unknown;
}
