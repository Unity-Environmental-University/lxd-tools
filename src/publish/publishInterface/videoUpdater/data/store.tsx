import { configureStore } from '@reduxjs/toolkit';
import {rootReducer} from "@publish/publishInterface/videoUpdater/data/rootReducer";


// Step 2: Configure the store
export const store = configureStore({
    reducer: rootReducer,
});


// Step 3: Infer RootState from the rootReducer
export type RootState = ReturnType<typeof rootReducer>;
// Step 4: Type for AppDispatch
export type KalturaAppDispatch = typeof store.dispatch;
