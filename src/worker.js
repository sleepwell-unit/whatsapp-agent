import { DurableObject } from 'cloudflare:workers';

const PORT = 3000;
const INSTANCE_NAME = 'whatsapp-lead-dashboard';

export class WhatsAppDashboardContainer extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.starting = null;
  }

  async fetch(request) {
    this.starting ??= this.startContainer().finally(() => { this.starting = null; });
    await this.starting;

    const url = new URL(request.url);
    url.protocol = 'http:';
    url.host = 'container';
    const forwarded = new Request(url, request);
    forwarded.headers.delete('host');
    return this.ctx.container.getTcpPort(PORT).fetch(forwarded);
  }

  async startContainer() {
    const container = this.ctx.container;
    if (!container.running) {
      container.start({
        image: container.images.base,
        instance: INSTANCE_NAME,
        enableInternet: true,
        env: {
          PORT: String(PORT),
          NODE_ENV: this.env.NODE_ENV || 'production',
          COOKIE_SECURE: 'true',
          TRUST_PROXY: '1',
          SUPABASE_URL: this.env.SUPABASE_URL,
          SUPABASE_SECRET_KEY: this.env.SUPABASE_SECRET_KEY,
          SUPABASE_SERVICE_ROLE_KEY: this.env.SUPABASE_SERVICE_ROLE_KEY,
          JWT_SECRET: this.env.JWT_SECRET,
          ADMIN_USERNAME: this.env.ADMIN_USERNAME,
          ADMIN_EMAIL: this.env.ADMIN_EMAIL,
          ADMIN_PASSWORD: this.env.ADMIN_PASSWORD,
          OPENAI_API_KEY: this.env.OPENAI_API_KEY || '',
          OPENAI_MODEL: this.env.OPENAI_MODEL || 'gpt-6-luna',
          BAILEYS_AUTH_DIR: '/app/auth_info_baileys'
        }
      });
    }
    await container.setInactivityTimeout(24 * 60 * 60 * 1000);
    const port = container.getTcpPort(PORT);
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        const response = await port.fetch('http://container/health', { signal: AbortSignal.timeout(1000) });
        await response.body?.cancel();
        if (response.ok) return;
      } catch { /* Wait for Express to start listening. */ }
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    throw new Error('Dashboard container did not become ready on port 3000');
  }
}

// Containers already created with the legacy scheduling policy cannot change
// policy in place. This new class is attached to a replacement application.
export class WhatsAppDashboardDurableContainer extends WhatsAppDashboardContainer {}

export default {
  async fetch(request, env) {
    const id = env.DASHBOARD_CONTAINER_V2.idFromName(INSTANCE_NAME);
    return env.DASHBOARD_CONTAINER_V2.get(id).fetch(request);
  }
};
