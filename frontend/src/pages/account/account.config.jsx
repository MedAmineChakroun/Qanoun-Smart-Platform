import CitizenSpace from '@/components/account/CitizenSpace.jsx';
import Favorites from '@/components/account/Favorites.jsx';
import LawyerSpace from '@/components/account/LawyerSpace.jsx';
import MyAnswers from '@/components/account/MyAnswers.jsx';
import MyQuestions from '@/components/account/MyQuestions.jsx';
import ToAnswer from '@/components/account/ToAnswer.jsx';
import Profile from './Profile';
import Space from './Space';

export default [
  {
    path: '/espace',
    element: <Space lawyer={<LawyerSpace />} citizen={<CitizenSpace />} />,
  },
  {
    path: '/espace/questions',
    element: <Space lawyer={<ToAnswer />} citizen={<MyQuestions />} />,
  },
  { path: '/espace/reponses', element: <Space lawyer={<MyAnswers />} /> },
  {
    path: '/espace/favoris',
    element: <Space lawyer={<Favorites />} citizen={<Favorites />} />,
  },
  { path: '/profil', element: <Profile /> },
];
