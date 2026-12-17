// IDE: sem projeto no endereço, a lista de projetos; com ?project=<id>, o projeto aberto.
import { createRoot } from 'react-dom/client';
import { PROJECT } from '/js/core/project.js';
import { Feedback } from './core';
import { Home } from './home';
import { Workspace } from './workspace';
import '../style.css';

createRoot(document.getElementById('root')!).render(<>{PROJECT ? <Workspace/> : <Home/>}<Feedback/></>);
