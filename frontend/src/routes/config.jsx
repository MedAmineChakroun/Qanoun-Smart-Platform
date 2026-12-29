import { Navigate } from 'react-router-dom';
import NotFound from '../pages/404/404';
import chatConfig from '../pages/chat/chat.config';
import homeConfig from '../pages/home/home.config';
import signinConfig from '../pages/signin/signin.config.jsx';
import signupConfig from '@/pages/signup/signup.config.jsx';
import {
  codesListConfig,
  codeDetailConfig,
  oldSearchConfig,
} from '@/pages/codes/codes.config.jsx';
import {
  forumListConfig,
  newQuestionConfig,
  questionDetailConfig,
} from '@/pages/forum/forum.config.jsx';
import verificationConfig from '@/pages/lawyer/lawyer.config.jsx';
import accountConfig from '@/pages/account/account.config.jsx';
import linksConfig from '@/pages/password/links.config.jsx';
import privacyConfig from '@/pages/privacy/privacy.config.jsx';
import adminConfig from '@/pages/admin/admin.config.jsx';

const routeConfigs = [
  chatConfig,
  homeConfig,
  codesListConfig,
  codeDetailConfig,
  oldSearchConfig,
  forumListConfig,
  newQuestionConfig,
  questionDetailConfig,
  verificationConfig,
  ...accountConfig,
  ...adminConfig,
  ...linksConfig,
  privacyConfig,
  signinConfig,
  signupConfig,
];

const routes = [
  ...routeConfigs,
  {
    path: '404',
    element: <NotFound />,
    public: true,
  },
  {
    path: '*',
    element: <Navigate to="404" replace />,
    public: true,
  },
];

export default routes;
