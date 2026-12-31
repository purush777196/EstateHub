import React, { useEffect, useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { PageHeader } from '@/components/common';
import { DataTable } from '@/components/dashboard';
import { Button, Card, Input, Modal, Select, StatusBadge } from '@/components/ui';
import { backendApiClient } from '@/services/apiClient';

type ProjectStatus = 'PLANNED' | 'ONGOING' | 'COMPLETED' | 'ON_HOLD';

interface BuilderProject {
  id: string;
  name: string;
  location: string;
  description: string;
  projectType: string;
  totalUnits: number;
  expectedCompletionDate: string;
  status: ProjectStatus;
}

export const BuilderProjects: React.FC = () => {
  const [projects, setProjects] = useState<BuilderProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [projectType, setProjectType] = useState('RESIDENTIAL');
  const [totalUnits, setTotalUnits] = useState('100');
  const [expectedCompletionDate, setExpectedCompletionDate] = useState('');

  const [editing, setEditing] = useState<BuilderProject | null>(null);
  const [editName, setEditName] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editStatus, setEditStatus] = useState<ProjectStatus>('PLANNED');

  const loadProjects = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await backendApiClient.get<BuilderProject[]>('/builder/projects');
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Unable to load projects');
      }
      setProjects(result.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load projects');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProjects();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const result = await backendApiClient.post<BuilderProject>('/builder/projects', {
        name: name.trim(),
        location: location.trim(),
        description: description.trim(),
        projectType,
        totalUnits: Number(totalUnits),
        expectedCompletionDate,
      });
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not create project');
      }
      setProjects((prev) => [result.data!, ...prev]);
      toast.success('Construction project created.');
      setName('');
      setLocation('');
      setDescription('');
      setExpectedCompletionDate('');
      setModalOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create project');
    }
  };

  const openEdit = (project: BuilderProject) => {
    setEditing(project);
    setEditName(project.name);
    setEditLocation(project.location);
    setEditDescription(project.description);
    setEditStatus(project.status);
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      const result = await backendApiClient.patch<BuilderProject>(`/builder/projects/${editing.id}`, {
        name: editName.trim(),
        location: editLocation.trim(),
        description: editDescription.trim(),
        status: editStatus,
      });
      if (!result.success || !result.data) {
        throw new Error(result.errors?.[0]?.message || result.error || 'Could not update project');
      }
      setProjects((prev) => prev.map((p) => (p.id === editing.id ? result.data! : p)));
      toast.success('Project updated.');
      setEditing(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update project');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Construction Projects"
        subtitle="Create, edit, and manage the status of your construction projects."
        actions={
          <Button variant="secondary" onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> New Project
          </Button>
        }
      />

      {loading ? (
        <p role="status" className="text-sm text-slate-600">Loading projects…</p>
      ) : error ? (
        <Card>
          <p className="mb-3 text-sm text-red-600">{error}</p>
          <Button variant="outline" onClick={() => void loadProjects()}>Try again</Button>
        </Card>
      ) : (
        <DataTable
          data={projects as unknown as Record<string, unknown>[]}
          columns={[
            { key: 'name', header: 'Project Name', sortable: true },
            { key: 'location', header: 'Location', sortable: true },
            { key: 'projectType', header: 'Type' },
            { key: 'totalUnits', header: 'Total Units' },
            { key: 'expectedCompletionDate', header: 'Expected Completion' },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge status={String(r.status)} /> },
            {
              key: 'actions',
              header: 'Actions',
              render: (r) => (
                <Button size="sm" variant="outline" onClick={() => openEdit(r as unknown as BuilderProject)}>
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </Button>
              ),
            },
          ]}
        />
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Construction Project">
        <form onSubmit={(e) => void handleCreate(e)} className="space-y-3">
          <Input placeholder="Project Name *" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input placeholder="Location *" value={location} onChange={(e) => setLocation(e.target.value)} required />
          <Input placeholder="Description (min 10 chars) *" value={description} onChange={(e) => setDescription(e.target.value)} required />
          <Select value={projectType} onChange={(e) => setProjectType(e.target.value)}>
            <option value="RESIDENTIAL">Residential</option>
            <option value="COMMERCIAL">Commercial</option>
            <option value="MIXED_USE">Mixed Use</option>
            <option value="VILLA_COMMUNITY">Villa Community</option>
            <option value="PLOTTED">Plotted</option>
          </Select>
          <Input type="number" placeholder="Total Units *" value={totalUnits} onChange={(e) => setTotalUnits(e.target.value)} required />
          <Input type="date" value={expectedCompletionDate} onChange={(e) => setExpectedCompletionDate(e.target.value)} required />
          <Button type="submit" variant="secondary" className="w-full">Create Project</Button>
        </form>
      </Modal>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Construction Project">
        <form onSubmit={(e) => void handleUpdate(e)} className="space-y-3">
          <Input label="Project Name" value={editName} onChange={(e) => setEditName(e.target.value)} required />
          <Input label="Location" value={editLocation} onChange={(e) => setEditLocation(e.target.value)} required />
          <Input label="Description" value={editDescription} onChange={(e) => setEditDescription(e.target.value)} required />
          <Select value={editStatus} onChange={(e) => setEditStatus(e.target.value as ProjectStatus)}>
            <option value="PLANNED">Planned</option>
            <option value="ONGOING">Ongoing</option>
            <option value="COMPLETED">Completed</option>
            <option value="ON_HOLD">On Hold</option>
          </Select>
          <Button type="submit" variant="secondary" className="w-full">Save Changes</Button>
        </form>
      </Modal>
    </div>
  );
};

export default BuilderProjects;
