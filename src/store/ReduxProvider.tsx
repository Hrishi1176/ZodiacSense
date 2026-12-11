'use client';

import React, { useState } from 'react';
import { Provider } from 'react-redux';
import { makeStore, type AppStore } from './index';

export default function ReduxProvider({ children }: { children: React.ReactNode }) {
  const [store] = useState<AppStore>(() => makeStore());
  return <Provider store={store}>{children}</Provider>;
}
