const userRepository = require('../repositories/userRepository');
const sessionRepository = require('../repositories/sessionRepository');
const { AppError } = require('../middleware/errorHandler');
const { generateId, hashPassword } = require('../utils/cryptoUtils');
const { VALID_ROLES, DEFAULT_USER_PERMISSIONS, normalizePermissions } = require('../utils/permissions');

const userService = {
  list(orgId) {
    return userRepository.findAllByOrg(orgId);
  },

  create(orgId, actor, payload) {
    const full_name = String(payload.full_name || '').trim();
    const email = String(payload.email || '').trim().toLowerCase();
    const password = String(payload.password || '');
    const role = String(payload.role || 'user');

    if (!full_name) throw new AppError(400, 'Full name is required.');
    if (!email || !email.includes('@')) throw new AppError(400, 'Valid email is required.');
    if (password.length < 6) throw new AppError(400, 'Password must be at least 6 characters.');
    if (!VALID_ROLES.includes(role) || role === 'owner') {
      throw new AppError(400, 'Role must be "admin" or "user".');
    }

    if (userRepository.findByEmail(email)) {
      throw new AppError(409, 'A user with that email already exists.');
    }

    const rawPerms = payload.permissions !== undefined ? payload.permissions : DEFAULT_USER_PERMISSIONS;
    const permissions = normalizePermissions(role, rawPerms);

    return userRepository.create({
      id: generateId('usr'),
      org_id: orgId,
      full_name,
      email,
      password_hash: hashPassword(password),
      role,
      permissions,
      is_active: payload.is_active !== undefined ? Boolean(payload.is_active) : true
    });
  },

  update(orgId, actor, id, payload) {
    const target = userRepository.findById(orgId, id);
    if (!target) throw new AppError(404, 'User not found.');

    if (target.role === 'owner' && actor.id !== target.id) {
      throw new AppError(403, 'Only the owner can edit their own account.');
    }

    const full_name = payload.full_name !== undefined ? String(payload.full_name).trim() : target.full_name;
    if (!full_name) throw new AppError(400, 'Full name is required.');

    let role = target.role;
    if (payload.role !== undefined && target.role !== 'owner') {
      if (payload.role !== 'admin' && payload.role !== 'user') {
        throw new AppError(400, 'Role must be "admin" or "user".');
      }
      role = payload.role;
    }

    const is_active = target.role === 'owner'
      ? true
      : (payload.is_active !== undefined ? Boolean(payload.is_active) : target.is_active);

    const permissions = payload.permissions !== undefined
      ? normalizePermissions(role, payload.permissions)
      : normalizePermissions(role, target.permissions);

    let password_hash = null;
    if (payload.password && String(payload.password).length > 0) {
      if (String(payload.password).length < 6) {
        throw new AppError(400, 'Password must be at least 6 characters.');
      }
      password_hash = hashPassword(String(payload.password));
    }

    const updated = userRepository.update(orgId, id, {
      full_name,
      role,
      permissions,
      is_active,
      password_hash
    });

    if (!is_active) {
      sessionRepository.deleteByUser(id);
    }

    return updated;
  },

  remove(orgId, actor, id) {
    const target = userRepository.findById(orgId, id);
    if (!target) throw new AppError(404, 'User not found.');
    if (target.role === 'owner') {
      throw new AppError(403, 'The organization owner account cannot be deleted.');
    }
    if (target.id === actor.id) {
      throw new AppError(400, 'You cannot delete your own account while signed in.');
    }

    sessionRepository.deleteByUser(id);
    userRepository.delete(orgId, id);
    return { deleted: true };
  }
};

module.exports = userService;
