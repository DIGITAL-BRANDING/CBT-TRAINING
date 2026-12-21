import type { Subject } from './types';
import { AREA_DETAILS, STUDY_AREAS, type StudyArea } from './study-areas';
import { Icon } from './visuals';

export function StudyAreaPicker({ area, subjects, onChange }: {
  area: StudyArea | ''; subjects: Subject[]; onChange: (area: StudyArea) => void;
}) {
  const hasOther = subjects.some(subject => !subject.tracks?.length);
  return <div className="study-area-picker" role="group" aria-label="Choose a study area">
    <div className="area-heading"><strong>Choose your study area</strong><p>General subjects are included in every area.</p></div>
    <div className="area-grid">{STUDY_AREAS.filter(item => item !== 'OTHER' || hasOther).map(item => {
      const detail = AREA_DETAILS[item];
      return <button key={item} type="button" className={'area-card ' + (area === item ? 'chosen' : '')} aria-pressed={area === item} onClick={() => onChange(item)}>
        <span className={'area-icon area-' + item.toLowerCase()}><Icon name={detail.icon} size={21}/></span>
        <span><strong>{detail.title}</strong><small>{detail.description}</small></span>
        {area === item && <Icon name="check" className="area-check" size={16}/>}
      </button>;
    })}</div>
  </div>;
}
