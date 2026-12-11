import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type Mode = 'chat' | 'video';

export interface UserSubscriptionView {
  planCode: 'free' | 'basic_99' | 'plus_299';
  includedChatMinutesRemaining: number;
  includedVideoMinutesRemaining: number;
  topupChatMinutes: number;
  topupVideoMinutes: number;
  totalChatMinutes: number;
  totalVideoMinutes: number;
}

export interface AstrologerCard {
  id: string;
  displayName: string;
  bio: string;
  languages: string[];
  specialties: string[];
  experienceYears: number;
  isOnline: boolean;
  supportsChat: boolean;
  supportsVideo: boolean;
  ratingAvg: number;
  totalConsultations: number;
  dailySlotsRemaining: number;
  monthlySlotsRemaining: number;
}

export interface PastConsultation {
  _id: string;
  mode: Mode;
  durationMinutes: number;
  status: string;
  astrologerId?: { displayName?: string };
}

interface ConsultationSliceState {
  mode: Mode;
  durationMinutes: number;
  languageFilter: string;
  astrologers: AstrologerCard[];
  subscription: UserSubscriptionView | null;
  mySessions: PastConsultation[];
  loading: boolean;
  busyId: string | null;
}

const initialState: ConsultationSliceState = {
  mode: 'chat',
  durationMinutes: 30,
  languageFilter: 'All',
  astrologers: [],
  subscription: null,
  mySessions: [],
  loading: false,
  busyId: null,
};

export const fetchMarketplaceData = createAsyncThunk(
  'consultations/fetchMarketplace',
  async (params: { mode: Mode; language: string; isAuthenticated: boolean }) => {
    const qs = new URLSearchParams();
    if (params.language !== 'All') qs.set('language', params.language);
    qs.set('mode', params.mode);

    const astroRes = await fetch(`/api/astrologers?${qs.toString()}`, { cache: 'no-store' });
    const astrologers = astroRes.ok
      ? ((await astroRes.json()) as { astrologers?: AstrologerCard[] }).astrologers || []
      : [];

    let subscription: UserSubscriptionView | null = null;
    let mySessions: PastConsultation[] = [];

    if (params.isAuthenticated) {
      const [subRes, sessRes] = await Promise.all([
        fetch('/api/subscriptions/user', { cache: 'no-store' }),
        fetch('/api/consultations', { cache: 'no-store' }),
      ]);
      if (subRes.ok) {
        subscription = ((await subRes.json()) as { subscription?: UserSubscriptionView }).subscription ?? null;
      }
      if (sessRes.ok) {
        mySessions = ((await sessRes.json()) as { consultations?: PastConsultation[] }).consultations || [];
      }
    }

    return { astrologers, subscription, mySessions };
  },
);

export const subscribeUserPlan = createAsyncThunk(
  'consultations/subscribeUser',
  async (planCode: 'basic_99' | 'plus_299', { rejectWithValue }) => {
    const res = await fetch('/api/subscriptions/user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'subscribe', planCode }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return rejectWithValue(data.error || 'Subscription failed');
    return true;
  },
);

export const topupUserMinutes = createAsyncThunk(
  'consultations/topupUser',
  async (params: { mode: Mode; durationMinutes: number }, { rejectWithValue }) => {
    const res = await fetch('/api/subscriptions/user', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'topup', mode: params.mode, durationMinutes: params.durationMinutes }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) return rejectWithValue(data.error || 'Top-up failed');
    return true;
  },
);

const consultationSlice = createSlice({
  name: 'consultations',
  initialState,
  reducers: {
    setMode(state, action: PayloadAction<Mode>) {
      state.mode = action.payload;
    },
    setDurationMinutes(state, action: PayloadAction<number>) {
      state.durationMinutes = action.payload;
    },
    setLanguageFilter(state, action: PayloadAction<string>) {
      state.languageFilter = action.payload;
    },
    setBusyId(state, action: PayloadAction<string | null>) {
      state.busyId = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMarketplaceData.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchMarketplaceData.fulfilled, (state, action) => {
        state.loading = false;
        state.astrologers = action.payload.astrologers;
        state.subscription = action.payload.subscription;
        state.mySessions = action.payload.mySessions;
      })
      .addCase(fetchMarketplaceData.rejected, (state) => {
        state.loading = false;
      });
  },
});

export const { setMode, setDurationMinutes, setLanguageFilter, setBusyId } = consultationSlice.actions;
export default consultationSlice.reducer;
