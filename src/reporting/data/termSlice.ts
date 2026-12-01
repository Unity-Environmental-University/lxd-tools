import { createSlice, PayloadAction } from "@reduxjs/toolkit";
import { ITermData } from "@ueu/ueu-canvas/term/Term";
import { LoadStatus } from "@/reporting/data/loadStatus";

type _ADD_TERM = "ADD_TERM";

interface TermState {
  terms: ITermData[];
  termsById: Record<number, ITermData>;
  status: LoadStatus;
  error?: string | undefined;
}

const initialState: TermState = {
  terms: [],
  termsById: {},
  status: "idle",
};

const termSlice = createSlice({
  name: "terms",
  initialState,
  reducers: {
    setStatus(state, action: PayloadAction<LoadStatus>) {
      state.status = action.payload;
    },
    addTerm: (state, action: PayloadAction<ITermData>) => {
      state.terms ??= [];
      state.terms = [...state.terms, action.payload];
      state.termsById[action.payload.id] = action.payload;
    },
    reset: (state: TermState) => {
      state.terms = [];
      state.status = "idle";
      state.error = undefined;
    },
  },
});

/** @lintignore */
export const { reset } = termSlice.actions;
export const { addTerm, setStatus } = termSlice.actions;
export const termReducer = termSlice.reducer;
