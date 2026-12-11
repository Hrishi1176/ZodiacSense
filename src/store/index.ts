import { configureStore } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import astrologerReducer from './slices/astrologerSlice';
import consultationReducer from './slices/consultationSlice';

export const makeStore = () =>
  configureStore({
    reducer: {
      astrologer: astrologerReducer,
      consultations: consultationReducer,
    },
  });

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
