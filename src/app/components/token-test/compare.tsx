import { createRoot } from 'react-dom/client';
import '../../../styles/index.css';
import original from './figma-original.png';
import { PersonRowGrazy } from './PersonRowGrazy';
import { PersonRowScreenshot } from './PersonRowScreenshot';

const person = { initials: 'JO', name: 'Edgar', role: 'Senior Full-stack Engineer', status: 'Status' };
const columns = [
  { title: 'Grazy as exported (12px squircle)', body: <div className="[&>div]:rounded-[12px]!"><PersonRowGrazy {...person} /></div> },
  { title: 'Figma original', body: <img src={original} alt="" width={280} style={{ margin: '-2px -4px -6px', maxWidth: 'none' }} /> },
  { title: 'Grazy corrected (22px squircle)', body: <PersonRowGrazy {...person} /> },
];

createRoot(document.getElementById('root')!).render(
  <div style={{ background: '#fff', color: '#111', padding: 12, display: 'flex', gap: 24, zoom: 1.5, height: '100vh' }}>
    {columns.map(({ title, body }) => (
      <div key={title} data-col={title}>
        <p style={{ fontSize: 11, marginBottom: 10 }}>{title}</p>
        {body}
      </div>
    ))}
  </div>,
);
