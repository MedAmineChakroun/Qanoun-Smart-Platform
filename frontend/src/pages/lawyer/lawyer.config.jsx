import { ROLE_LAWYER } from '@/app/auth/authLogic';
import Verification from './Verification';

export default {
  path: '/avocat/verification',
  element: <Verification />,
  role: ROLE_LAWYER,
};
