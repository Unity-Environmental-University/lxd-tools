// utils/testUtils.ts
import { AnyAction, ThunkAction, ThunkDispatch } from "@reduxjs/toolkit";

interface _TestAsyncThunkParams<ThunkParams extends ThunkDispatch<any, unknown, AnyAction>> {
  thunk: ThunkAction<Promise<void>, any, unknown, AnyAction>;
  params: ThunkParams;
  expectedActions: AnyAction[];
}

export function mockAll<T>(partials: Partial<T>[], filler: T) {
  return partials.map((p) => ({ ...filler, ...p })) as T[];
}
