import useAsyncData from './useAsyncData';
import {
  capdApi,
  doctorApi,
  patientApi,
  reservationApi,
  surveyApi,
  reportApi,
  anomalyApi,
} from '../api/apiClient';
import {
  normalizeAnomaly,
  normalizeCapd,
  normalizeDoctor,
  normalizePatient,
  normalizeQuestion,
  normalizeReservation,
  normalizeReport,
  normalizeAnswer,
  addDays,
  getDateRangeKeys,
  toDateKey,
} from '../api/adapters';
import type {
  ApiError,
  CapdRecord,
  Id,
  Patient,
  RawReservation,
  Reservation,
  SurveyAnswer,
  SurveyQuestion,
} from '../types/domain';

export interface ReservationSurveyBundle extends Reservation {
  questions: SurveyQuestion[];
  answers: SurveyAnswer[];
}

export interface PatientSurveyOverview {
  reservations: ReservationSurveyBundle[];
  pendingQuestions: number;
  approvedQuestions: number;
  rejectedQuestions: number;
  submittedSurveys: number;
  totalAnswers: number;
}

const emptySurveyOverview = (): PatientSurveyOverview => ({
  reservations: [],
  pendingQuestions: 0,
  approvedQuestions: 0,
  rejectedQuestions: 0,
  submittedSurveys: 0,
  totalAnswers: 0,
});


const DOCTOR_RESERVATION_LOOKBACK_DAYS = 30;
const DOCTOR_RESERVATION_LOOKAHEAD_DAYS = 0;
const RESERVATION_DATE_QUERY_BATCH_SIZE = 20;
const SURVEY_OVERVIEW_LOOKBACK_DAYS = 30;
const SURVEY_OVERVIEW_LOOKAHEAD_DAYS = 90;
const pendingTempCapdRequests = new Map<string, Promise<CapdRecord | null>>();

export function usePatientMe() {
  return useAsyncData(async () => normalizePatient(await patientApi.getMe()), []);
}

export function useDoctorMe() {
  return useAsyncData(async () => normalizeDoctor(await doctorApi.getMe()), []);
}

export function usePatientCapdRecords() {
  return useAsyncData(async () => {
    const records = await capdApi.getMine();
    return (records || []).map(normalizeCapd).sort((a, b) => b.date.localeCompare(a.date));
  }, [], { initialData: [] });
}

export function usePatientTempCapd(date: string | null | undefined) {
  return useAsyncData(async () => {
    if (!date) return null;

    if (!pendingTempCapdRequests.has(date)) {
      const request = capdApi.getTemp(date)
        .then(record => (record ? normalizeCapd(record) : null))
        .catch((error) => {
          if ((error as ApiError).status === 404) return null;
          throw error;
        })
        .finally(() => {
          pendingTempCapdRequests.delete(date);
        });

      pendingTempCapdRequests.set(date, request);
    }

    return pendingTempCapdRequests.get(date);
  }, [date], { initialData: null });
}

export function usePatientReservations() {
  return useAsyncData(async () => {
    const reservations = await reservationApi.getMine();
    return (reservations || []).map(normalizeReservation).sort((a, b) => {
      return String(a.reservationDate).localeCompare(String(b.reservationDate));
    });
  }, [], { initialData: [] });
}

export function useDoctorPatients() {
  return useAsyncData(async () => {
    const patients = await doctorApi.getPatients();
    return (patients || []).map(normalizePatient);
  }, [], { initialData: [] });
}

export function useDoctorPatientProfile(patientId: Id | null | undefined) {
  return useAsyncData(async () => {
    if (!patientId) return null;
    return normalizePatient(await doctorApi.getPatientProfile(patientId as Id));
  }, [patientId], { initialData: null });
}

export function useDoctorPatientProfiles(patientIds: Id[] = []) {
  const idsKey = patientIds.map(String).filter(Boolean).join(',');

  return useAsyncData(async () => {
    const ids = idsKey ? idsKey.split(',') : [];
    if (ids.length === 0) return [];

    const profiles = await Promise.all(ids.map(async (patientId) => {
      try {
        return normalizePatient(await doctorApi.getPatientProfile(patientId as Id));
      } catch {
        return null;
      }
    }));

    return profiles.filter((profile): profile is Patient => Boolean(profile));
  }, [idsKey], { initialData: [] });
}

export function useDoctorPatientRecords(patientId: Id | null | undefined) {
  return useAsyncData(async () => {
    if (!patientId) return [];
    const records = await capdApi.getDoctorRecords(patientId as Id);
    return (records || []).map(normalizeCapd).sort((a, b) => b.date.localeCompare(a.date));
  }, [patientId], { initialData: [] });
}

export function useDoctorPatientBundle(patientId: Id | null | undefined) {
  return useAsyncData<{ patient: Patient | null; records: CapdRecord[] }>(async () => {
    if (!patientId) return { patient: null, records: [] };

    const [patient, records] = await Promise.all([
      doctorApi.getPatientProfile(patientId as Id),
      capdApi.getDoctorRecords(patientId as Id),
    ]);

    return {
      patient: normalizePatient(patient),
      records: (records || []).map(normalizeCapd).sort((a, b) => b.date.localeCompare(a.date)),
    };
  }, [patientId], { initialData: { patient: null, records: [] } });
}

export function useDoctorReservationsByDate(date: string = toDateKey()) {
  return useAsyncData(async () => {
    const reservations = await reservationApi.getDoctorByDate(date);
    return (reservations || []).map(normalizeReservation).sort((a, b) => {
      return String(a.reservationDate).localeCompare(String(b.reservationDate));
    });
  }, [date], { initialData: [] });
}

export function useDoctorReservationsByDateRange(startDate: string | null | undefined, endDate: string | null | undefined) {
  return useAsyncData(async () => {
    if (!startDate || !endDate) return [];

    const dateKeys = getDateRangeKeys(startDate, endDate);
    const reservations: RawReservation[] = [];

    for (let index = 0; index < dateKeys.length; index += RESERVATION_DATE_QUERY_BATCH_SIZE) {
      const batchDates = dateKeys.slice(index, index + RESERVATION_DATE_QUERY_BATCH_SIZE);
      const batchReservations = await Promise.all(
        batchDates.map(date => reservationApi.getDoctorByDate(date)),
      );

      reservations.push(...batchReservations.flat());
    }

    return dedupeReservations(reservations.map(normalizeReservation))
      .sort((a, b) => String(b.reservationDate).localeCompare(String(a.reservationDate)));
  }, [startDate, endDate], { initialData: [] });
}

export function useDoctorReservationOverview(anchorDate: string = toDateKey()) {
  const startDate = toDateKey(addDays(anchorDate, -DOCTOR_RESERVATION_LOOKBACK_DAYS));
  const endDate = toDateKey(addDays(anchorDate, DOCTOR_RESERVATION_LOOKAHEAD_DAYS));

  return useDoctorReservationsByDateRange(startDate, endDate);
}

export function usePatientQuestions(reservationId: Id | null | undefined) {
  return useAsyncData(async () => {
    if (!reservationId) return [];
    const questions = await surveyApi.getPatientQuestions(reservationId as Id).catch((error) => {
      if ((error as ApiError).status === 404) return [];
      throw error;
    });
    return (questions || []).map(normalizeQuestion);
  }, [reservationId], { initialData: [] });
}

export function useDoctorQuestions(reservationId: Id | null | undefined) {
  return useAsyncData(async () => {
    if (!reservationId) return [];
    const questions = await surveyApi.getDoctorQuestions(reservationId as Id);
    return (questions || []).map(normalizeQuestion);
  }, [reservationId], { initialData: [] });
}

export function useDoctorAnswers(reservationId: Id | null | undefined) {
  return useAsyncData(async () => {
    if (!reservationId) return [];
    const answers = await surveyApi.getDoctorAnswers(reservationId as Id);
    return (answers || []).map(normalizeAnswer);
  }, [reservationId], { initialData: [] });
}

export function usePatientAnswers(reservationId: Id | null | undefined) {
  return useAsyncData(async () => {
    if (!reservationId) return [];
    const answers = await surveyApi.getPatientAnswers(reservationId as Id).catch((error) => {
      if ((error as ApiError).status === 404) return [];
      throw error;
    });
    return (answers || []).map(normalizeAnswer);
  }, [reservationId], { initialData: [] });
}

export function useDoctorPatientSurveyOverview(patientId: Id | null | undefined) {
  return useAsyncData(async () => {
    if (!patientId) {
      return emptySurveyOverview();
    }

    const startDate = toDateKey(addDays(toDateKey(), -SURVEY_OVERVIEW_LOOKBACK_DAYS));
    const endDate = toDateKey(addDays(toDateKey(), SURVEY_OVERVIEW_LOOKAHEAD_DAYS));
    const dateKeys = getDateRangeKeys(startDate, endDate);
    const reservations: RawReservation[] = [];

    for (let index = 0; index < dateKeys.length; index += RESERVATION_DATE_QUERY_BATCH_SIZE) {
      const batchDates = dateKeys.slice(index, index + RESERVATION_DATE_QUERY_BATCH_SIZE);
      const batchReservations = await Promise.all(
        batchDates.map(date => reservationApi.getDoctorByDate(date)),
      );

      reservations.push(...batchReservations.flat());
    }

    const patientReservations = dedupeReservations(reservations.map(normalizeReservation))
      .filter(reservation => String(reservation.patientId) === String(patientId))
      .sort((a, b) => String(b.reservationDate).localeCompare(String(a.reservationDate)));

    const surveyBundles = await Promise.all(patientReservations.map(async (reservation) => {
      const [questions, answers] = await Promise.all([
        surveyApi.getDoctorQuestions(reservation.reservationId as Id).catch(() => []),
        surveyApi.getDoctorAnswers(reservation.reservationId as Id).catch(() => []),
      ]);

      return {
        questions: (questions || []).map(normalizeQuestion),
        answers: (answers || []).map(normalizeAnswer),
      };
    }));

    return surveyBundles.reduce<PatientSurveyOverview>((summary, bundle, index) => {
      const reservation = patientReservations[index] as Reservation;

      summary.reservations.push({
        ...reservation,
        questions: bundle.questions,
        answers: bundle.answers,
      });
      summary.pendingQuestions += bundle.questions.filter(question => question.status === 'PENDING').length;
      summary.approvedQuestions += bundle.questions.filter(question => question.status === 'APPROVED').length;
      summary.rejectedQuestions += bundle.questions.filter(question => question.status === 'REJECTED').length;
      summary.totalAnswers += bundle.answers.length;
      if (bundle.answers.length > 0) summary.submittedSurveys += 1;

      return summary;
    }, emptySurveyOverview());
  }, [patientId], {
    initialData: emptySurveyOverview(),
  });
}

export function usePatientReports(patientId: Id | null | undefined) {
  return useAsyncData(async () => {
    if (!patientId) return [];
    const reports = await reportApi.getReports(patientId as Id);
    return (reports || []).map(normalizeReport);
  }, [patientId], { initialData: [] });
}

export function useAnomalyResults(patientId: Id | null | undefined) {
  return useAsyncData(async () => {
    if (!patientId) return [];
    const results = await anomalyApi.getResults(patientId as Id);
    return (results || []).map(normalizeAnomaly);
  }, [patientId], { initialData: [] });
}

export function getLatestRecord(records: CapdRecord[] = []): CapdRecord | null {
  return records[0] || null;
}

export function getUpcomingReservation(reservations: Reservation[] = []): Reservation | null {
  const now = new Date();

  return reservations
    .map(reservation => ({
      reservation,
      reservationTime: getReservationTimeValue(reservation),
    }))
    .filter(({ reservationTime }) => reservationTime >= now.getTime())
    .sort((a, b) => a.reservationTime - b.reservationTime)[0]?.reservation || null;
}

function getReservationTimeValue(reservation: Partial<Reservation> = {}): number {
  if (reservation.dateTime) {
    const dateTime = new Date(reservation.dateTime);
    if (!Number.isNaN(dateTime.getTime())) return dateTime.getTime();
  }

  if (!reservation.date || reservation.date === '-') return 0;

  const time = reservation.time && reservation.time !== '-' ? reservation.time : '00:00';
  const dateTime = new Date(`${reservation.date}T${String(time).slice(0, 5)}:00`);

  return Number.isNaN(dateTime.getTime()) ? 0 : dateTime.getTime();
}

function dedupeReservations(reservations: Reservation[]): Reservation[] {
  return Array.from(new Map(
    reservations.map(reservation => [String(reservation.reservationId || reservation.id), reservation]),
  ).values());
}
