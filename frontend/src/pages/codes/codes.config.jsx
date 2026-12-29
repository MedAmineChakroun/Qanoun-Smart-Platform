import Codes from './Codes';
import CodeDetail from './CodeDetail';
import OldSearchLink from './OldSearchLink';

export const codesListConfig = {
  path: '/codes',
  element: <Codes />,
  public: true,
};

export const codeDetailConfig = {
  path: '/codes/:slug',
  element: <CodeDetail />,
  public: true,
};

export const oldSearchConfig = {
  path: '/recherche',
  element: <OldSearchLink />,
  public: true,
};
