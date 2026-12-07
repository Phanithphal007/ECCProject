import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'motion/react';
import { Plus, Edit2, Trash2, AlertCircle } from 'lucide-react';
import { PageHeader } from '../components/ui/PageHeader';
import { StatusBadge } from '../components/ui/StatusBadge';
import { Modal } from '../components/ui/Modal';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { useApp } from '../context/useApp';
import { apiClient } from '../services/apiClient';

const ROLE_LABELS = {
  admin: 'Academic Admin',
  teacher: 'Teacher / Grade Lead',
  parent: 'Parent / Guardian',
  student: 'Student Account',
  user: 'Staff / General'
};

export const UsersView = () => {
  const { t } = useTranslation();
  const { addToast } = useApp();
  const [users, setUsers] = useState([]);
  const [errorMsg, setErrorMsg] = useState(null);

  const loadUsers = async () => {
    setErrorMsg(null);
    try {
      const res = await apiClient.get('/users.php');
      if (res && res.success === false) {
        throw new Error(res.error || 'Failed to load system users.');
      }
      const list = Array.isArray(res) ? res : (res?.data || []);
      setUsers(list);
    } catch (err) {
      console.error('Failed to load users:', err);
      setErrorMsg(err?.response?.data?.error || err?.message || 'Unable to load system users.');
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const [isOpen, setIsOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('teacher');

  const [editingUser, setEditingUser] = useState(null);
  const [userToDelete, setUserToDelete] = useState(null);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) return;

    const userObj = {
      name: newName.trim(),
      username: newName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, ''),
      role: newRole,
      email: newEmail.trim().toLowerCase(),
      password: newPassword.trim() || 'Ecc@2026!',
      status: 'Active'
    };

    try {
      const res = await apiClient.post('/users.php', userObj);
      if (res && res.success === false) {
        throw new Error(res.error || 'Could not create system user.');
      }
      const created = res?.data || res;
      setUsers((prev) => [created, ...prev]);
      setIsOpen(false);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewRole('teacher');
      addToast({
        type: 'success',
        title: t('users.add_user', 'User Created'),
        message: `${created.name || userObj.name} has been created.`
      });
    } catch (err) {
      console.error('Failed to create user:', err);
      addToast({
        type: 'error',
        title: 'User Creation Failed',
        message: err?.response?.data?.error || err?.response?.data?.message || err.message || 'Could not create system user.'
      });
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    try {
      const payload = {
        name: editingUser.name,
        email: editingUser.email,
        role: editingUser.role,
        status: editingUser.status,
        ...(editingUser.newPassword ? { password: editingUser.newPassword } : {})
      };
      const res = await apiClient.put(`/users.php?id=${encodeURIComponent(editingUser.id)}`, payload);
      if (res && res.success === false) {
        throw new Error(res.error || 'Could not update system user.');
      }
      const updated = res?.data || { ...editingUser, ...payload };
      setUsers((prev) => prev.map((u) => (u.id === editingUser.id ? { ...u, ...updated } : u)));
      setEditingUser(null);
      addToast({
        type: 'success',
        title: 'User Updated',
        message: `${updated.name} permissions and profile updated.`
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Update Failed',
        message: err?.response?.data?.error || err?.message || 'Could not update system user.'
      });
    }
  };

  const handleDeleteConfirm = async () => {
    if (!userToDelete) return;
    try {
      await apiClient.delete(`/users.php?id=${encodeURIComponent(userToDelete.id)}`);
      setUsers((prev) => prev.filter((u) => u.id !== userToDelete.id));
      addToast({
        type: 'warning',
        title: 'User Removed',
        message: `Account ${userToDelete.name} removed.`
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Delete Failed',
        message: err?.response?.data?.error || err?.message || 'Could not delete user account.'
      });
    } finally {
      setUserToDelete(null);
    }
  };

  const formatTimestamp = (ts) => {
    if (!ts) return 'Recent';
    const d = new Date(String(ts).replace(' ', 'T'));
    return isNaN(d.getTime()) ? String(ts) : d.toLocaleDateString();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6 max-w-7xl mx-auto"
    >
      <PageHeader
        title={t('users.title')}
        subtitle={t('users.subtitle')}
      >
        <button
          onClick={() => setIsOpen(true)}
          className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <Plus size={15} />
          <span>{t('users.add_user')}</span>
        </button>
      </PageHeader>

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex items-center justify-between gap-3 text-xs text-rose-800 dark:text-rose-200">
          <span className="flex items-center gap-2"><AlertCircle size={16} /> {errorMsg}</span>
          <button onClick={loadUsers} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer">Retry</button>
        </div>
      )}

      <div className="bg-white dark:bg-[#111C32] rounded-xl border border-slate-200 dark:border-[#29364D] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-[#1E293B] border-b border-slate-200 dark:border-[#29364D] text-slate-500 dark:text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4">{t('users.name')}</th>
                <th className="py-3 px-4">{t('users.role')}</th>
                <th className="py-3 px-4">{t('users.email')}</th>
                <th className="py-3 px-4">{t('users.last_active')}</th>
                <th className="py-3 px-4">{t('common.status')}</th>
                <th className="py-3 px-4 text-right">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#29364D]">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-[#1E293B]/50 transition-colors">
                  <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-white">
                    {u.name}
                    <p className="text-[11px] font-normal text-slate-400">@{u.username}</p>
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-indigo-700 dark:text-indigo-400">
                    {ROLE_LABELS[u.role] || u.role}
                  </td>
                  <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                    {u.email}
                  </td>
                  <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">
                    {u.lastLogin || formatTimestamp(u.updated_at || u.created_at)}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={u.status || 'Active'} size="sm" />
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-2">
                      <button
                        onClick={() => setEditingUser({ ...u, newPassword: '' })}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        title={t('common.edit', 'Edit User')}
                      >
                        <Edit2 size={14} />
                      </button>
                      {u.id !== 'USR-ADMIN-01' && (
                        <button
                          onClick={() => setUserToDelete(u)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                          title="Delete User"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create User Modal */}
      <Modal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={t('users.add_user')}
        description={t('users.subtitle')}
      >
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('users.name')} *</label>
            <input
              type="text"
              required
              placeholder="e.g. Sreymom Meas"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('users.email', 'Email Address')} *</label>
            <input
              type="email"
              required
              placeholder="e.g. sreymom@ecc.edu.kh"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('users.role')}</label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
              >
                <option value="teacher">{t('users.role_teacher', 'Teacher / Grade Lead')}</option>
                <option value="admin">{t('users.role_admin', 'Academic Admin')}</option>
                <option value="parent">Parent / Guardian</option>
                <option value="student">Student</option>
                <option value="user">{t('users.role_staff', 'Staff / General')}</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Initial Password</label>
              <input
                type="password"
                placeholder="Default: Ecc@2026!"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="pt-3 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={() => setIsOpen(false)} className="px-4 py-2 rounded-lg text-slate-500 dark:text-slate-400 font-semibold cursor-pointer">
              {t('common.cancel')}
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer">
              {t('common.save')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit User Modal */}
      <Modal
        isOpen={!!editingUser}
        onClose={() => setEditingUser(null)}
        title="Edit System User"
        description="Update user profile, role permissions, or account status."
      >
        {editingUser && (
          <form onSubmit={handleUpdate} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('users.name')} *</label>
              <input
                type="text"
                required
                value={editingUser.name || ''}
                onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('users.email', 'Email Address')} *</label>
              <input
                type="email"
                required
                value={editingUser.email || ''}
                onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('users.role')}</label>
                <select
                  value={editingUser.role || 'user'}
                  disabled={editingUser.id === 'USR-ADMIN-01'}
                  onChange={(e) => setEditingUser({ ...editingUser, role: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                >
                  <option value="admin">Academic Admin</option>
                  <option value="teacher">Teacher / Grade Lead</option>
                  <option value="parent">Parent / Guardian</option>
                  <option value="student">Student</option>
                  <option value="user">Staff / General</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">{t('common.status')}</label>
                <select
                  value={editingUser.status || 'Active'}
                  disabled={editingUser.id === 'USR-ADMIN-01'}
                  onChange={(e) => setEditingUser({ ...editingUser, status: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">Reset Password (Optional)</label>
              <input
                type="password"
                placeholder="Leave blank to keep existing password"
                value={editingUser.newPassword || ''}
                onChange={(e) => setEditingUser({ ...editingUser, newPassword: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
              <button type="button" onClick={() => setEditingUser(null)} className="px-4 py-2 rounded-lg text-slate-500 dark:text-slate-400 font-semibold cursor-pointer">
                {t('common.cancel')}
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold cursor-pointer">
                {t('common.save')}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={!!userToDelete}
        onClose={() => setUserToDelete(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete User Account"
        description={userToDelete ? `Are you sure you want to permanently remove system user "${userToDelete.name}" (${userToDelete.email})?` : ''}
        confirmLabel="Delete User"
        confirmVariant="danger"
      />
    </motion.div>
  );
};

