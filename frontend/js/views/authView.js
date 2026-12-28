import { api } from '../api.js';
import { escapeHtml } from '../utils.js';

function slugPreview(val) {
  return String(val || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export function renderAuthView({ tenant, onAuthenticated }) {
  const root = document.getElementById('auth-root');
  const shell = document.getElementById('app-shell');
  shell.classList.add('hidden');
  root.classList.remove('hidden');

  // Unknown subdomain state (e.g. nope.localhost:3000)
  if (tenant && tenant.not_found) {
    root.innerHTML = `
      <div class="auth-screen">
        <div class="auth-card">
          <div class="auth-brand">
            <div class="brand-mark">!</div>
            <div>
              <h1>Workspace Not Found</h1>
              <p>No organization with slug <strong>${escapeHtml(tenant.slug)}</strong></p>
            </div>
          </div>
          <p class="cell-secondary" style="margin-bottom:18px">
            Double-check the subdomain spelling, or go back to the main portal to sign in or create a new organization.
          </p>
          <a href="${escapeHtml(tenant.root_url || '/')}" class="btn btn-primary" style="width:100%; text-decoration:none">
            Go to Main Portal
          </a>
        </div>
      </div>
    `;
    return;
  }

  const isTenantSubdomain = Boolean(tenant && tenant.mode === 'tenant' && tenant.organization);
  let mode = 'login';
  let errorMsg = '';

  function render() {
    const title = isTenantSubdomain ? tenant.organization.name : 'Attendance Manager';
    const subtitle = isTenantSubdomain
      ? `${tenant.organization.slug}.${window.location.hostname.split('.').slice(1).join('.') || 'localhost'}`
      : 'Multi-organization workspace';
    const mark = (title || 'A').charAt(0).toUpperCase();

    root.innerHTML = `
      <div class="auth-screen">
        <div class="auth-card">
          <div class="auth-brand">
            <div class="brand-mark">${escapeHtml(mark)}</div>
            <div>
              <h1>${escapeHtml(title)}</h1>
              <p>${escapeHtml(subtitle)}</p>
            </div>
          </div>

          ${!isTenantSubdomain ? `
            <div class="auth-tabs">
              <button type="button" class="auth-tab ${mode === 'login' ? 'active' : ''}" data-mode="login">Sign In</button>
              <button type="button" class="auth-tab ${mode === 'register' ? 'active' : ''}" data-mode="register">Create Organization</button>
            </div>
          ` : ''}

          ${errorMsg ? `<div class="auth-error">${escapeHtml(errorMsg)}</div>` : ''}

          ${mode === 'login' ? `
            <form id="auth-login-form" class="form-grid">
              ${!isTenantSubdomain ? `
                <div class="form-field full">
                  <label>Organization Slug (optional)</label>
                  <input class="input" name="slug" placeholder="e.g. jef or northstar-studio" />
                </div>
              ` : ''}
              <div class="form-field full">
                <label>Email *</label>
                <input class="input" type="email" name="email" required placeholder="you@company.com" />
              </div>
              <div class="form-field full">
                <label>Password *</label>
                <input class="input" type="password" name="password" required placeholder="••••••••" />
              </div>
              <div class="form-field full">
                <button type="submit" class="btn btn-primary" style="width:100%">
                  ${isTenantSubdomain ? `Sign In to ${escapeHtml(tenant.organization.name)}` : 'Sign In'}
                </button>
              </div>
            </form>
            <div class="auth-hint">
              ${isTenantSubdomain
                ? `Not your organization? <a href="${escapeHtml(tenant.root_url || '/')}" style="color:var(--accent); text-decoration:none;">Switch workspace</a>`
                : `Signing in redirects you to <code>&lt;slug&gt;.localhost:${escapeHtml(window.location.port || '3000')}</code>`
              }
            </div>
          ` : `
            <form id="auth-register-form" class="form-grid">
              <div class="form-field full">
                <label>Organization Name *</label>
                <input class="input" name="organization_name" id="reg-org-name" required placeholder="e.g. Acme Corp" />
              </div>
              <div class="form-field full">
                <label>Organization Slug (Subdomain) *</label>
                <input class="input" name="slug" id="reg-org-slug" required placeholder="e.g. acme-corp" />
                <div class="cell-secondary" id="reg-slug-preview">URL: http://&lt;slug&gt;.localhost:${escapeHtml(window.location.port || '3000')}</div>
              </div>
              <div class="form-field full">
                <label>Your Full Name *</label>
                <input class="input" name="full_name" required placeholder="e.g. Alex Morgan" />
              </div>
              <div class="form-field full">
                <label>Work Email *</label>
                <input class="input" type="email" name="email" required placeholder="owner@acmecorp.com" />
              </div>
              <div class="form-field full">
                <label>Password *</label>
                <input class="input" type="password" name="password" required minlength="6" placeholder="At least 6 characters" />
              </div>
              <div class="form-field full">
                <button type="submit" class="btn btn-primary" style="width:100%">Create Organization</button>
              </div>
            </form>
          `}
        </div>
      </div>
    `;

    root.querySelectorAll('.auth-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        mode = btn.dataset.mode;
        errorMsg = '';
        render();
      });
    });

    if (mode === 'login') {
      root.querySelector('#auth-login-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        errorMsg = '';
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          const data = await api.login(payload);
          if (data.redirect_url) {
            window.location.href = data.redirect_url;
            return;
          }
          onAuthenticated(data);
        } catch (err) {
          errorMsg = err.message;
          render();
        }
      });
    } else {
      const nameInput = root.querySelector('#reg-org-name');
      const slugInput = root.querySelector('#reg-org-slug');
      const previewEl = root.querySelector('#reg-slug-preview');
      const portPart = window.location.port ? `:${window.location.port}` : '';
      let slugEdited = false;

      const updatePreview = () => {
        const s = slugPreview(slugInput.value) || '<slug>';
        previewEl.textContent = `URL: http://${s}.localhost${portPart}`;
      };

      slugInput.addEventListener('input', () => {
        slugEdited = true;
        updatePreview();
      });
      nameInput.addEventListener('input', () => {
        if (!slugEdited) {
          slugInput.value = slugPreview(nameInput.value);
          updatePreview();
        }
      });

      root.querySelector('#auth-register-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        errorMsg = '';
        const payload = Object.fromEntries(new FormData(e.target).entries());
        try {
          const data = await api.register(payload);
          if (data.redirect_url) {
            window.location.href = data.redirect_url;
            return;
          }
          onAuthenticated(data);
        } catch (err) {
          errorMsg = err.message;
          render();
        }
      });
    }
  }

  render();
}
