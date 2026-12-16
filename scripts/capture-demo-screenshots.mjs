import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE_URL = process.env.DEMO_BASE_URL || "http://localhost:3000";
const LOGIN_URL = `${BASE_URL}/login/happydog-homolog`;
const OUTPUT_DIR = path.resolve(process.cwd(), "public/images/demo-tour");

async function dismissAlertModals(page) {
  for (let i = 0; i < 4; i++) {
    const closeBtn = page
      .locator(
        'button[aria-label="Fechar alerta"], button[aria-label="Fechar notificação"], div.fixed.z-50 button:has-text("Fechar")'
      )
      .first();
    if ((await closeBtn.count()) > 0 && (await closeBtn.isVisible())) {
      await closeBtn.click().catch(() => {});
      await page.waitForTimeout(300);
    } else {
      break;
    }
  }
}

async function waitForPageReady(page) {
  await page.waitForLoadState("networkidle", { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(900);
  await dismissAlertModals(page);
}

async function loginAndOpen(browser, { email, password, url, viewport }) {
  const context = await browser.newContext({
    viewport: viewport ?? { width: 1440, height: 900 },
    locale: "pt-BR",
  });
  const page = await context.newPage();

  await page.goto(LOGIN_URL, { waitUntil: "networkidle", timeout: 30000 });
  await page.fill("#email", email);
  await page.fill("#password", password);
  await Promise.all([
    page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 25000 }),
    page.click('button[type="submit"]'),
  ]);

  if (url) {
    await page.goto(`${BASE_URL}${url}`, {
      waitUntil: "networkidle",
      timeout: 30000,
    });
  }
  await waitForPageReady(page);
  return { context, page };
}

async function saveShot(page, filename) {
  const fullPath = path.join(OUTPUT_DIR, filename);
  await page.screenshot({
    path: fullPath,
    type: "jpeg",
    quality: 85,
  });
  const stats = fs.statSync(fullPath);
  console.log(`Saved ${filename} (${Math.round(stats.size / 1024)} KB)`);
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const browser = await chromium.launch({ headless: true });

  try {
    // 1. Perfil Admin (Dany) + telas administrativas
    {
      const { context, page } = await loginAndOpen(browser, {
        email: "dany@happydog-homolog.com.br",
        password: "Happy@2026",
        url: "/dashboard",
        viewport: { width: 1440, height: 900 },
      });

      await saveShot(page, "perfil-admin.jpg");

      // func-reserva-hotel.jpg
      await page.goto(`${BASE_URL}/dashboard/pedidos?tab=hotel`, {
        waitUntil: "networkidle",
      });
      await waitForPageReady(page);
      await saveShot(page, "func-reserva-hotel.jpg");

      // func-aviso-pedidos.jpg (aba Solicitações de Banho)
      await page.goto(`${BASE_URL}/dashboard/pedidos?tab=banhos`, {
        waitUntil: "networkidle",
      });
      await waitForPageReady(page);
      await saveShot(page, "func-aviso-pedidos.jpg");

      // func-reposicao.jpg (aba Reposições)
      await page.goto(`${BASE_URL}/dashboard/pedidos?tab=reposicoes`, {
        waitUntil: "networkidle",
      });
      await waitForPageReady(page);
      await saveShot(page, "func-reposicao.jpg");

      // func-checkin.jpg (Thor selecionado)
      await page.goto(`${BASE_URL}/dashboard/checkin?dogId=seed-dog-thor`, {
        waitUntil: "networkidle",
      });
      await waitForPageReady(page);
      // Selecionar Thor caso não esteja pré-selecionado, ou abrir painel de medicação/pertences
      const thorBtn = page.locator("button", { hasText: "Thor" });
      if (await thorBtn.count()) {
        await thorBtn.first().click();
        await page.waitForTimeout(500);
      }
      await saveShot(page, "func-checkin.jpg");

      // func-checkout.jpg (abrir modal de check-out)
      await page.goto(`${BASE_URL}/dashboard/checkout`, {
        waitUntil: "networkidle",
      });
      await waitForPageReady(page);
      const checkoutBtn = page.locator("button", { hasText: "Realizar Check-out" });
      if (await checkoutBtn.count()) {
        await checkoutBtn.first().click();
        await page.waitForTimeout(600);
      }
      await saveShot(page, "func-checkout.jpg");

      // func-aviso-mensagem.jpg
      await page.goto(`${BASE_URL}/dashboard/mensagens`, {
        waitUntil: "networkidle",
      });
      await waitForPageReady(page);
      const marianaBtn = page.locator("button", { hasText: "Mariana Costa" });
      if (await marianaBtn.count()) {
        await marianaBtn.first().click();
        await page.waitForTimeout(500);
      }
      await saveShot(page, "func-aviso-mensagem.jpg");

      // func-alimentacao.jpg
      await page.goto(`${BASE_URL}/dashboard/alimentacao`, {
        waitUntil: "networkidle",
      });
      await waitForPageReady(page);
      await saveShot(page, "func-alimentacao.jpg");

      // func-medicacao.jpg
      await page.goto(`${BASE_URL}/dashboard/medicacao`, {
        waitUntil: "networkidle",
      });
      await waitForPageReady(page);
      await saveShot(page, "func-medicacao.jpg");

      // func-contratos.jpg
      await page.goto(`${BASE_URL}/dashboard/contratos`, {
        waitUntil: "networkidle",
      });
      await waitForPageReady(page);
      await saveShot(page, "func-contratos.jpg");

      // func-equipe-rh.jpg (Equipe & Filiais com nova função Administrativo e Fernanda)
      await page.goto(`${BASE_URL}/dashboard/equipe`, {
        waitUntil: "networkidle",
      });
      await waitForPageReady(page);
      await saveShot(page, "func-equipe-rh.jpg");

      // func-financeiro.jpg (aba Recebimentos com Detalhar despesas expandido)
      await page.goto(`${BASE_URL}/dashboard/financeiro`, {
        waitUntil: "networkidle",
      });
      await waitForPageReady(page);
      const detailBtn = page.locator("button", { hasText: "Detalhar despesas" });
      if (await detailBtn.count()) {
        await detailBtn.first().click();
        await page.waitForTimeout(400);
      }
      await saveShot(page, "func-financeiro.jpg");

      // func-livro-caixa.jpg (aba Livro-Caixa Contábil)
      const cashbookTab = page.locator("button", {
        hasText: "Livro-Caixa Contábil",
      });
      if (await cashbookTab.count()) {
        await cashbookTab.first().click();
        await page.waitForTimeout(500);
      }
      await saveShot(page, "func-livro-caixa.jpg");

      // func-inteligencia.jpg
      await page.goto(`${BASE_URL}/dashboard/inteligencia`, {
        waitUntil: "networkidle",
      });
      await waitForPageReady(page);
      await saveShot(page, "func-inteligencia.jpg");

      // func-aniversariantes.jpg
      const birthdayHeading = page.locator("h2, h3", {
        hasText: "Aniversariantes do Mês",
      });
      if (await birthdayHeading.count()) {
        await birthdayHeading.first().scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
      }
      await saveShot(page, "func-aniversariantes.jpg");

      // func-nescau.jpg (/dashboard com widget da nescAU aberto e respondendo)
      await page.goto(`${BASE_URL}/dashboard`, {
        waitUntil: "networkidle",
      });
      await waitForPageReady(page);
      const nescauOpenBtn = page.locator("button", { hasText: "nescAU" }).last();
      if (await nescauOpenBtn.count()) {
        await nescauOpenBtn.click();
        await page.waitForTimeout(400);
        const quickChip = page.locator("button", {
          hasText: "Resumo financeiro do mês",
        });
        if (await quickChip.count()) {
          await quickChip.first().click();
          await page.waitForTimeout(3500);
        } else {
          const input = page.locator('input[placeholder*="Pergunte"]');
          if (await input.count()) {
            await input.first().fill("Resumo financeiro do mês");
            await page.locator('button[aria-label="Enviar pergunta para nescAU"]').click();
            await page.waitForTimeout(3500);
          }
        }
      }
      await saveShot(page, "func-nescau.jpg");

      await context.close();
    }

    // 2. Perfil Tutor Mobile (Mariana Costa) + func-pix-tutor.jpg
    {
      const { context, page } = await loginAndOpen(browser, {
        email: "tutor01@happydog-homolog.com.br",
        password: "Tutor@2026",
        url: "/tutor",
        viewport: { width: 430, height: 932 },
      });
      await saveShot(page, "perfil-tutor-mobile.jpg");

      const financeHeading = page.locator("h2", {
        hasText: "Financeiro & Contratos",
      });
      if (await financeHeading.count()) {
        await financeHeading.first().scrollIntoViewIfNeeded();
        await page.waitForTimeout(400);
      }
      const tutorDetailBtn = page.locator("button", {
        hasText: "Detalhar despesas",
      });
      if (await tutorDetailBtn.count()) {
        await tutorDetailBtn.first().click();
        await page.waitForTimeout(400);
      }
      await saveShot(page, "func-pix-tutor.jpg");

      await context.close();
    }

    // 3. Perfil TV (tv.patio)
    {
      const { context, page } = await loginAndOpen(browser, {
        email: "tv.patio@happydog-homolog.com.br",
        password: "Happy@2026",
        url: "/dashboard/tv",
        viewport: { width: 1440, height: 900 },
      });
      await saveShot(page, "perfil-tv.jpg");
      await context.close();
    }

    // 4. Perfil Banhista (banho)
    {
      const { context, page } = await loginAndOpen(browser, {
        email: "banho@happydog-homolog.com.br",
        password: "Happy@2026",
        url: "/dashboard/banhos",
        viewport: { width: 1440, height: 900 },
      });
      await saveShot(page, "perfil-banhista.jpg");
      await context.close();
    }

    // 5. Perfil Monitor (monitor) + func-diario.jpg
    {
      const { context, page } = await loginAndOpen(browser, {
        email: "monitor@happydog-homolog.com.br",
        password: "Happy@2026",
        url: "/dashboard/diario",
        viewport: { width: 1440, height: 900 },
      });
      await saveShot(page, "perfil-monitor.jpg");
      await saveShot(page, "func-diario.jpg");
      await context.close();
    }

    // 6. Perfil Coordenador / Administrativo (Fernanda)
    {
      const { context, page } = await loginAndOpen(browser, {
        email: "coordenador@happydog-homolog.com.br",
        password: "Happy@2026",
        url: "/dashboard/tutores",
        viewport: { width: 1440, height: 900 },
      });
      await saveShot(page, "perfil-coordenador.jpg");
      await context.close();
    }

    console.log("Todos os 23 screenshots (6 perfis + 17 funcionalidades) foram capturados com sucesso!");
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error("Erro ao capturar screenshots:", err);
  process.exit(1);
});
