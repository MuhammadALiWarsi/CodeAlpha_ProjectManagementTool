import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Plus } from 'lucide-react';
import { AvatarStack } from '../components/Avatar.jsx';
import ProjectFormModal from '../components/ProjectFormModal.jsx';
import Spinner from '../components/Spinner.jsx';
import { useSocket } from '../context/SocketContext.jsx';
import { api } from '../lib/api.js';

function ProjectCard({ project }) {
  const percent = project.taskCount ? Math.round((project.completedCount / project.taskCount) * 100) : 0;

  return (
    <Link
      to={`/projects/${project.id}`}
      className="group flex flex-col rounded-2xl border border-line bg-white p-5 shadow-card transition-shadow hover:shadow-lift"
    >
      <div className="flex items-center gap-2.5">
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-xl font-display text-base font-bold text-white"
          style={{ backgroundColor: project.color }}
        >
          {project.name[0].toUpperCase()}
        </span>
        <h2 className="min-w-0 truncate text-lg font-semibold">{project.name}</h2>
      </div>
      <p className="mt-2.5 line-clamp-2 min-h-10 text-sm text-muted">{project.description || 'No description yet.'}</p>
      <div className="mt-4">
        <div className="h-1.5 overflow-hidden rounded-full bg-lane">
          <div className="h-full rounded-full" style={{ width: `${percent}%`, backgroundColor: project.color }} />
        </div>
        <div className="mt-3 flex items-center justify-between">
          <AvatarStack users={project.members} />
          <span className="text-xs text-muted">
            {project.completedCount} of {project.taskCount} done
          </span>
        </div>
      </div>
    </Link>
  );
}

export default function DashboardPage() {
  const { socket } = useSocket();
  const navigate = useNavigate();
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api('/projects');
      setProjects(data.projects);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!socket) return undefined;
    socket.on('projects:changed', load);
    return () => socket.off('projects:changed', load);
  }, [socket, load]);

  const createProject = async (values) => {
    const { project } = await api('/projects', { method: 'POST', body: values });
    navigate(`/projects/${project.id}`);
  };

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-3xl font-semibold tracking-tight">Your projects</h1>
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            <Plus className="size-4" /> New project
          </button>
        </div>

        {error && <p className="mt-6 text-sm text-danger" role="alert">{error}</p>}
        {!projects && !error && <Spinner />}

        {projects?.length === 0 && (
          <div className="mt-10 rounded-2xl border border-dashed border-line px-6 py-16 text-center">
            <h2 className="text-lg font-semibold">No projects yet</h2>
            <p className="mx-auto mt-1 max-w-sm text-sm text-muted">Create your first board, or ask a teammate to invite you to theirs.</p>
          </div>
        )}

        {projects?.length > 0 && (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
        )}
      </div>

      {creating && <ProjectFormModal onSubmit={createProject} onClose={() => setCreating(false)} />}
    </div>
  );
}
