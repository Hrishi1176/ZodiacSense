import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';

export type AstroTab = 'workspace' | 'profile' | 'plans';
export type AstroPlanCode = 'starter_199' | 'pro_599' | 'master_1299';

export interface AstrologerProfileState {
  _id: string;
  displayName: string;
  bio: string;
  experienceYears: number;
  languages: string[];
  specialties: string[];
  planCode: AstroPlanCode;
  kycStatus: 'pending' | 'approved' | 'rejected';
  isOnline: boolean;
  supportsChat: boolean;
  supportsVideo: boolean;
  ratingAvg: number;
  ratingCount: number;
  totalConsultations: number;
  totalEarningsPaise: number;
}

export interface AstrologerQuotaState {
  dayKey: string;
  dailyUsersLimit: number;
  dailyTopupUsersAdded: number;
  dailyUsersCap: number;
  dailyUsersUsed: number;
  monthKey: string;
  monthlyUsersLimit: number;
  monthlyUsersUsed: number;
}

export interface AstrologerSessionItem {
  _id: string;
  mode: 'chat' | 'video';
  durationMinutes: number;
  status: string;
  astrologerEarningPaise: number;
  userId?: { name?: string };
}

interface AstrologerSliceState {
  registered: boolean;
  loading: boolean;
  busy: boolean;
  initialized: boolean;
  activeTab: AstroTab;
  profile: AstrologerProfileState | null;
  quota: AstrologerQuotaState | null;
  sessions: AstrologerSessionItem[];
  error: string | null;
}

const initialState: AstrologerSliceState = {
  registered: false,
  loading: false,
  busy: false,
  initialized: false,
  activeTab: 'workspace',
  profile: null,
  quota: null,
  sessions: [],
  error: null,
};

export const fetchAstrologerWorkspace = createAsyncThunk(
  'astrologer/fetchWorkspace',
  async (_, { rejectWithValue }) => {
    const res = await fetch('/api/astrologers/me', { cache: 'no-store' });
    const data = (await res.json()) as {
      error?: string;
      registered?: boolean;
      profile?: AstrologerProfileState;
      quota?: AstrologerQuotaState;
      sessions?: AstrologerSessionItem[];
    };
    if (!res.ok) {
      return rejectWithValue(data.error || 'Failed to load astrologer workspace');
    }
    return data;
  },
);

export const onboardAstrologer = createAsyncThunk(
  'astrologer/onboard',
  async (
    payload: {
      displayName: string;
      bio: string;
      experienceYears: number;
      languages: string[];
      specialties: string[];
      supportsChat: boolean;
      supportsVideo: boolean;
      planCode: AstroPlanCode;
    },
    { dispatch, rejectWithValue },
  ) => {
    const res = await fetch('/api/astrologers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      return rejectWithValue(data.error || 'Onboarding failed');
    }
    await dispatch(fetchAstrologerWorkspace());
    return true;
  },
);

export const runAstrologerAction = createAsyncThunk(
  'astrologer/runAction',
  async (payload: Record<string, unknown>, { dispatch, rejectWithValue }) => {
    const res = await fetch('/api/astrologers/me', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      return rejectWithValue(data.error || 'Action failed');
    }
    await dispatch(fetchAstrologerWorkspace());
    return true;
  },
);

const astrologerSlice = createSlice({
  name: 'astrologer',
  initialState,
  reducers: {
    setAstrologerTab(state, action: PayloadAction<AstroTab>) {
      state.activeTab = action.payload;
    },
    resetAstrologerState() {
      return initialState;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchAstrologerWorkspace.pending, (state) => {
        if (!state.initialized) state.loading = true;
        state.error = null;
      })
      .addCase(fetchAstrologerWorkspace.fulfilled, (state, action) => {
        state.loading = false;
        state.initialized = true;
        state.registered = Boolean(action.payload.registered);
        state.profile = action.payload.profile ?? null;
        state.quota = action.payload.quota ?? null;
        state.sessions = action.payload.sessions ?? [];
      })
      .addCase(fetchAstrologerWorkspace.rejected, (state, action) => {
        state.loading = false;
        state.initialized = true;
        state.error = String(action.payload || action.error.message || 'Failed');
      })
      .addCase(onboardAstrologer.pending, (state) => {
        state.busy = true;
        state.error = null;
      })
      .addCase(onboardAstrologer.fulfilled, (state) => {
        state.busy = false;
      })
      .addCase(onboardAstrologer.rejected, (state, action) => {
        state.busy = false;
        state.error = String(action.payload || action.error.message || 'Onboarding failed');
      })
      .addCase(runAstrologerAction.pending, (state) => {
        state.busy = true;
        state.error = null;
      })
      .addCase(runAstrologerAction.fulfilled, (state) => {
        state.busy = false;
      })
      .addCase(runAstrologerAction.rejected, (state, action) => {
        state.busy = false;
        state.error = String(action.payload || action.error.message || 'Action failed');
      });
  },
});

export const { setAstrologerTab, resetAstrologerState } = astrologerSlice.actions;
export default astrologerSlice.reducer;
