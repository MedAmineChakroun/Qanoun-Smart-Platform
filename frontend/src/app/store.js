import { configureStore } from '@reduxjs/toolkit';
import { thunk } from 'redux-thunk';
import userReducer from '@/app/state/user/userSlice';
import conversationsReducer from '@/app/state/conversation/conversationSlice';

const store = configureStore({
  reducer: {
    user: userReducer,
    conversations: conversationsReducer,
  },
  middleware: (getdefaultMiddleware) => getdefaultMiddleware().concat([thunk]),
  devTools: true,
});

export default store;
