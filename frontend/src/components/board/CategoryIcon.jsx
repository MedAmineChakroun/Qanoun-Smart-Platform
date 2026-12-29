import {
  Building2Icon,
  FileTextIcon,
  GavelIcon,
  HeartHandshakeIcon,
  HomeIcon,
  BriefcaseIcon,
  CircleHelpIcon,
} from 'lucide-react';

const ICONS = {
  famille: HeartHandshakeIcon,
  travail: BriefcaseIcon,
  penal: GavelIcon,
  immobilier: HomeIcon,
  societes: Building2Icon,
  civil: FileTextIcon,
  autre: CircleHelpIcon,
};

/** Icône d'un domaine du droit. */
export default function CategoryIcon({ category, ...props }) {
  const Icon = ICONS[category] ?? CircleHelpIcon;
  return <Icon aria-hidden="true" {...props} />;
}
