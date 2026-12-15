import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

test("workspace financial workflow covers expenses, payroll, budgets, billing and exports", async ({ page, browser }) => {
  test.setTimeout(180_000);
  const admin = process.env.BOOTSTRAP_ADMIN_EMAIL;
  const adminPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!admin || !adminPassword) throw new Error("Set bootstrap administrator credentials for the isolated E2E database.");
  const tag = randomUUID().slice(0, 8);
  const companyName = "Electrical " + tag;
  const projectName = "Site " + tag;
  const supplier = "Hardware " + tag;
  const manager = "manager-" + tag + "@example.test";
  const subcontractor = "sub-" + tag + "@example.test";
  const password = "browser-fixture-password";
  page.on("dialog", dialog => dialog.accept());

  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await login(page, admin, adminPassword);
  await page.getByRole("link", { name: "Master data", exact: true }).click();
  await page.getByRole("link", { name: "Suppliers", exact: true }).click();
  await page.getByRole("button", { name: "Add supplier" }).click();
  await page.getByLabel("Supplier name").fill(supplier);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("cell", { name: supplier, exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Edit " + supplier }).click();
  const supplierDialog = page.getByRole("dialog", { name: "Edit supplier" });
  await expect(supplierDialog.getByLabel("Supplier name")).toHaveValue(supplier);
  await supplierDialog.getByRole("button", { name: "Save" }).click();
  await expect(supplierDialog).toHaveCount(0);
  await page.getByRole("link", { name: "Projects", exact: true }).click();
  await page.getByRole("link", { name: "New project" }).click();
  await expect(page.getByRole("heading", { name: "New project", exact: true })).toBeVisible();
  const schedule = page.getByRole("group", { name: "Schedule and budget" });
  expect(await schedule.locator("input, select").evaluateAll(fields => fields.map(field => field.getAttribute("name"))))
    .toEqual(["startDate", "targetDate", "budget", "status"]);
  await page.getByLabel("Project code").fill("C-" + tag);
  await page.getByLabel("Name", { exact: true }).fill(projectName);
  await page.getByLabel("Location").fill("Manila");
  await page.getByLabel("Budget ceiling (PHP)").fill("1000000.00");
  await page.getByLabel("Start date").fill("2026-01-01");
  await page.getByLabel("Target date").fill("2026-12-31");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: projectName })).toBeVisible();
  const project = new URL(page.url()).pathname;
  const breadcrumb = page.getByRole("navigation", { name: "Breadcrumb" });
  await expect(breadcrumb.getByRole("link", { name: "Projects" })).toHaveAttribute("href", "/projects");
  await expect(breadcrumb.locator('[aria-current="page"]')).toHaveText(projectName);
  const editProject = page.getByRole("button", { name: "Edit project" });
  await editProject.click();
  const projectDialog = page.getByRole("dialog", { name: "Edit project" });
  await projectDialog.getByLabel("Location").fill("Discarded change");
  await page.keyboard.press("Escape");
  await expect(projectDialog).toHaveCount(0);
  await expect(editProject).toBeFocused();
  await editProject.click();
  await expect(projectDialog.getByLabel("Location")).toHaveValue("Manila");
  await projectDialog.getByLabel("Location").fill("Quezon City");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/C-.+ · Quezon City/)).toBeVisible();
  await page.goto("/projects?q=" + encodeURIComponent(projectName));
  await expect(page.getByRole("link", { name: projectName })).toBeVisible();

  await page.goto("/subcontractors/new");
  await page.getByLabel("Company name").fill(companyName);
  await page.getByLabel("Contact name").fill("Site contact");
  await page.getByLabel("Email").fill("electrical@example.test");
  await page.getByLabel("Phone").fill("09123456789");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: companyName })).toBeVisible();
  await page.getByRole("button", { name: "Edit subcontractor" }).click();
  const companyDialog = page.getByRole("dialog", { name: "Edit subcontractor" });
  await companyDialog.getByLabel("Contact name").fill("Electrical contact");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/Electrical contact ·/)).toBeVisible();
  await page.goto("/subcontractors?q=" + encodeURIComponent(companyName));
  await expect(page.getByRole("link", { name: companyName })).toBeVisible();

  await page.goto(project + "/assignments");
  await expect(breadcrumb.getByRole("link", { name: projectName })).toHaveAttribute("href", project);
  await breadcrumb.getByRole("link", { name: projectName }).click();
  await expect(page.getByRole("heading", { name: projectName })).toBeVisible();
  await page.getByRole("link", { name: "Manage assignments" }).click();
  await page.locator(".page-actions").getByRole("button", { name: "Assign subcontractor" }).click();
  await page.getByRole("combobox", { name: "Subcontractor", exact: true }).selectOption({ label: companyName });
  await page.getByLabel("Scope of work").fill("Electrical installation");
  await page.getByLabel("Initial budget (PHP)").fill("600000.00");
  await page.getByRole("button", { name: "Create assignment" }).click();
  await expect(page.getByRole("heading", { name: "Electrical installation" })).toBeVisible();
  const assignment = new URL(page.url()).pathname;
  await page.getByRole("button", { name: "Edit assignment" }).click();
  const assignmentDialog = page.getByRole("dialog", { name: "Edit assignment" });
  await assignmentDialog.getByLabel("Scope of work").fill("Electrical fit-out");
  await assignmentDialog.getByRole("button", { name: "Save" }).click();
  await expect(assignmentDialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Electrical fit-out" })).toBeVisible();

  for (const [email, role, membership] of [
    [manager, "MANAGER", new RegExp(projectName)],
    [subcontractor, "SUBCONTRACTOR", companyName],
  ] as const) {
    await page.goto("/users?id=new");
    await page.getByLabel("Name", { exact: true }).fill(email.split("@")[0]);
    await page.getByLabel("Email").fill(email);
    await page.getByRole("combobox", { name: "Role", exact: true }).selectOption(role);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("checkbox", { name: membership }).check();
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("cell", { name: email, exact: true })).toBeVisible({ timeout: 15000 });
  }
  await page.getByRole("link", { name: "Edit " + subcontractor.split("@")[0] }).click();
  const userDialog = page.getByRole("dialog", { name: "Edit user" });
  await userDialog.getByLabel("Name", { exact: true }).fill("Electrical submitter " + tag);
  await userDialog.getByRole("button", { name: "Save" }).click();
  await expect(userDialog).toHaveCount(0);
  await page.goto("/users?q=" + encodeURIComponent(subcontractor));
  await page.getByRole("link", { name: "Edit Electrical submitter " + tag }).click();
  await expect(userDialog.getByLabel("Name", { exact: true })).toHaveValue("Electrical submitter " + tag);
  await expect(userDialog.getByRole("checkbox", { name: companyName })).toBeChecked();
  await userDialog.getByRole("button", { name: "Close" }).click();
  await expect(page).toHaveURL(/users\?q=/);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);

  const sub = await browser.newPage();
  sub.on("dialog", dialog => dialog.accept());
  await login(sub, subcontractor, password);
  await expect(sub.getByRole("link", { name: "Approvals", exact: true })).toHaveCount(0);
  await sub.goto(assignment);
  await sub.getByRole("link", { name: "New expense" }).click();
  await expect(sub.getByRole("dialog", { name: "New expense" })).toBeVisible();
  await expect(sub.getByRole("dialog").locator('select[name="assignmentId"]')).toHaveValue(assignment.split("/").at(-1)!);
  await sub.getByRole("combobox", { name: "Category", exact: true }).selectOption({ label: "Materials" });
  await expect(sub.getByLabel("Supplier")).toHaveAttribute("list", "supplier-suggestions");
  expect(await sub.locator("#supplier-suggestions option").evaluateAll(options => options.map(option => option.getAttribute("value")))).toContain(supplier);
  await sub.getByLabel("Supplier").fill(supplier);
  await sub.getByLabel("Transaction date").fill("2026-11-20");
  await sub.getByRole("button", { name: "Add item" }).click();
  for (const [index, values] of [["Screws", "kg", "10", "250"], ["Cement", "bag", "5", "300"]].entries()) {
    for (const [position, label] of ["Material / service", "Unit", "Quantity", "Unit price (PHP)"].entries()) {
      const field = sub.getByLabel(label, { exact: true }).nth(index);
      if (label === "Unit") await field.selectOption(values[position]);
      else await field.fill(values[position]);
    }
  }
  await sub.getByRole("button", { name: "Save draft" }).click();
  await expect(sub.getByRole("heading", { name: supplier })).toBeVisible();
  const expense = new URL(sub.url()).pathname;
  await sub.getByRole("button", { name: "Edit draft" }).click();
  const draftDialog = sub.getByRole("dialog", { name: "Edit expense draft" });
  await draftDialog.getByLabel("Description").fill("Purchased at site");
  await sub.getByRole("button", { name: "Save draft" }).click();
  await expect(draftDialog).toHaveCount(0);
  await expect(sub.getByText("Purchased at site")).toBeVisible();
  await expect(sub.getByText("PHP 4,000.00", { exact: true })).toBeVisible();
  if (process.env.S3_BUCKET) {
    await sub.getByLabel("Receipt (JPG, PNG or PDF, up to 5 MB)").setInputFiles({
      name: "proof.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
    });
    await sub.getByRole("button", { name: "Upload receipt" }).click();
    const receipt = sub.getByRole("link", { name: "proof.pdf", exact: true });
    await expect(receipt).toBeVisible();
    const receiptPath = (await receipt.getAttribute("href"))!;
    expect((await page.request.get(receiptPath, { maxRedirects: 0 })).status()).toBe(401);
    const signed = await sub.request.get(receiptPath, { maxRedirects: 0 });
    expect(signed.status()).toBe(302);
    expect((await sub.request.get(signed.headers().location)).status()).toBe(200);
  }
  await sub.getByRole("button", { name: "Submit for review" }).click();
  await expect(sub.getByText("Pending", { exact: true })).toBeVisible();
  await sub.goto(assignment);
  await expect(sub.locator(".metric-card").filter({ has: sub.getByText("Remaining", { exact: true }) })).toContainText("PHP 600,000.00");
  await expect(sub.getByText("PHP 4,000.00", { exact: true })).toHaveCount(2);

  const review = await browser.newPage();
  review.on("dialog", dialog => dialog.accept());
  await login(review, manager, password);
  await review.getByRole("link", { name: "Approvals", exact: true }).click();
  await review.getByRole("link", { name: supplier }).click();
  await expect(review.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Approvals" })).toHaveAttribute("href", "/approvals");
  await review.getByLabel("Approval remarks (optional)").fill("Verified at site");
  await review.getByRole("button", { name: "Approve expense" }).click();
  await expect(review.getByText("Approved", { exact: true })).toBeVisible();
  await expect(review).toHaveURL(new RegExp(expense + "$"));
  await review.getByRole("link", { name: "View assignment budget" }).click();
  await expect(review.locator(".metric-card").filter({ has: review.getByText("Remaining", { exact: true }) })).toContainText("PHP 596,000.00");

  await review.getByRole("link", { name: "Reports", exact: true }).click();
  await review.getByRole("combobox", { name: "Status", exact: true }).selectOption("APPROVED");
  await review.getByRole("button", { name: "Apply filters" }).click();
  await expect(review.getByRole("link", { name: supplier })).toBeVisible();
  const exportPath = (await review.getByRole("link", { name: "Export CSV" }).getAttribute("href"))!;
  const csv = await review.request.get(exportPath);
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain(`"${supplier}","2026-11-20","APPROVED","4000.00"`);
  await review.goto(assignment);
  await review.locator(".page-actions").getByRole("link", { name: "New payroll" }).click();
  const payrollModal = review.getByRole("dialog", { name: "New payroll" });
  await expect(payrollModal).toBeVisible();
  const workerField = payrollModal.getByLabel("Worker name");
  await workerField.focus();
  const focusedStyle = await workerField.evaluate(el => ({
    height: el.getBoundingClientRect().height,
    shadow: getComputedStyle(el).boxShadow,
  }));
  expect(focusedStyle.height).toBeGreaterThanOrEqual(44);
  expect(focusedStyle.shadow).toContain("3px");
  const originalSize = review.viewportSize()!;
  for (const width of [390, 1280]) {
    await review.setViewportSize({ width, height: 650 });
    const layout = await payrollModal.evaluate(dialog => {
      const content = dialog.querySelector(".edit-dialog-content")!;
      const close = dialog.querySelector(".edit-dialog-close")!;
      const save = dialog.querySelector(".edit-dialog-footer button[type=submit]") as HTMLButtonElement;
      const initialTop = close.getBoundingClientRect().top;
      content.scrollTop = content.scrollHeight;
      return {
        scrolled: content.scrollTop > 0,
        fixedActions: close.getBoundingClientRect().top === initialTop,
        fitsWidth: content.scrollWidth === content.clientWidth,
        saveVisible: save.form === content.querySelector("form") && save.getBoundingClientRect().top === initialTop && initialTop >= content.getBoundingClientRect().bottom,
      };
    });
    expect(layout).toEqual({ scrolled: true, fixedActions: true, fitsWidth: true, saveVisible: true });
  }
  await review.setViewportSize(originalSize);
  await review.keyboard.press("Escape");
  await expect(review).toHaveURL(new RegExp(assignment + "$"));
  await review.getByRole("link", { name: "New payroll" }).click();
  await review.getByLabel("Worker name").fill("Worker " + tag);
  await review.getByLabel("Designation").fill("Installer");
  await review.getByLabel("Period start").fill("2026-11-01");
  await review.getByLabel("Period end").fill("2026-11-15");
  await review.getByLabel("Daily rate or fixed salary (PHP)").fill("500.00");
  await review.getByLabel("Working days").fill("3");
  await review.getByLabel("Overtime (PHP)").fill("150");
  await review.getByLabel("Deductions (PHP)").fill("50");
  await review.getByRole("button", { name: "Save payroll" }).click();
  await expect(review.getByRole("heading", { name: "Worker " + tag, exact: true })).toBeVisible();
  await expect(review.getByText("PHP 1,600.00", { exact: true })).toBeVisible();
  await review.getByRole("combobox", { name: "Status" }).selectOption("PAID");
  await review.getByLabel("Payment date (required for Paid)").fill("2026-11-20");
  await review.getByLabel("Payment reference (required for Paid)").fill("PAY-" + tag);
  await review.getByRole("button", { name: "Save payroll" }).click();
  await expect(review.getByRole("heading", { name: "Edit pending payroll" })).toHaveCount(0);
  await review.getByRole("link", { name: "View assignment", exact: true }).click();
  await expect(review.locator(".metric-card").filter({ has: review.getByText("Remaining", { exact: true }) })).toContainText("PHP 594,400.00");

  await login(page, admin, adminPassword);
  await page.goto(project);
  await page.getByLabel("Signed adjustment (PHP)").fill("200");
  await page.getByLabel("Reason", { exact: true }).fill("Contingency approved");
  await page.getByRole("button", { name: "Apply adjustment" }).click();
  await expect(page.getByRole("cell", { name: "Contingency approved" })).toBeVisible();

  await page.getByRole("link", { name: "View project billing" }).click();
  await page.getByRole("button", { name: "Add client" }).click();
  const clientModal = page.getByRole("dialog", { name: "Add client" });
  await clientModal.getByLabel("Client name").fill("Client " + tag);
  await clientModal.getByRole("button", { name: "Add client" }).click();
  await expect(page).toHaveURL(/\/billing$/);
  await expect(page.getByRole("heading", { name: "Set project client and contract" })).toBeVisible();
  const contractPanel = page.locator("section").filter({ has: page.getByRole("heading", { name: "Set project client and contract" }) });
  await contractPanel.getByRole("combobox", { name: "Project", exact: true }).selectOption({ label: projectName });
  await contractPanel.getByRole("combobox", { name: "Client", exact: true }).selectOption({ label: "Client " + tag });
  await contractPanel.getByLabel("Contract amount (PHP)").fill("12000");
  await contractPanel.getByRole("button", { name: "Save contract" }).click();
  await expect(page.getByRole("cell", { name: "Client " + tag })).toBeVisible();
  await review.getByRole("link", { name: "Client billing", exact: true }).click();
  await review.getByRole("link", { name: "New billing" }).click();
  const billingModal = review.getByRole("dialog", { name: "New billing" });
  await billingModal.getByRole("combobox", { name: "Project and client" }).selectOption({ label: projectName + " · Client " + tag });
  await billingModal.getByLabel("Description").fill("Fixture billing");
  await billingModal.getByLabel("Billing date").fill("2026-11-01");
  await billingModal.getByLabel("Due date").fill("2099-12-01");
  await billingModal.getByLabel("Amount (PHP)").fill("2000");
  await billingModal.getByRole("button", { name: "Issue billing" }).click();
  await expect(review.getByRole("heading", { name: "Fixture billing" })).toBeVisible();
  await review.getByLabel("Payment date").fill("2026-11-20");
  await review.getByLabel("Amount (PHP)").fill("500");
  await review.getByLabel("Payment method").fill("Transfer");
  await review.getByLabel("Payment reference").fill("TRANSFER-" + tag);
  await review.getByRole("button", { name: "Record payment" }).click();
  await expect(review.getByText("Partially paid", { exact: true })).toBeVisible();
  await expect(review.getByText("PHP 1,500.00", { exact: true })).toBeVisible();
  await expect(sub.getByRole("link", { name: "Client billing", exact: true })).toHaveCount(0);

  await review.goto("/subcontractor-report?project=" + project.split("/").at(-1));
  await expect(review.getByRole("heading", { name: "Subcontractor financial summary" })).toBeVisible();
  const reportTable = review.getByRole("table").filter({ has: review.getByRole("columnheader", { name: "Lifetime actual" }) }).first();
  await expect(reportTable.getByRole("cell", { name: "5,600.00", exact: true })).toHaveCount(4);
  await expect(reportTable.locator("tfoot")).toContainText("Grand total");
  await expect(reportTable.getByRole("columnheader", { name: "Period expenses (PHP)", exact: true })).toHaveAttribute("colspan", "4");
  await reportTable.getByRole("link", { name: companyName }).click();
  await expect(review).toHaveURL(/detail=1$/);
  await expect(review.getByRole("link", { name: "Worker " + tag })).toBeVisible();

  for (const [name, signature] of [["Export PDF", "%PDF"], ["Export Excel", "PK"]]) {
    const path = (await review.getByRole("link", { name }).getAttribute("href"))!;
    const response = await review.request.get(path);
    expect(response.status()).toBe(200);
    expect((await response.body()).subarray(0, signature.length).toString()).toBe(signature);
    const anonymous = await browser.newContext();
    expect((await anonymous.request.get(path)).status()).toBe(401);
    await anonymous.close();
  }
  await review.goto("/dashboard");
  const dashboard = review.locator("main");
  for (const [label, amount] of [
    ["Revised project budgets", "PHP 1,000,200.00"], ["Total actual expenses", "PHP 5,600.00"],
    ["Paid payroll", "PHP 1,600.00"], ["Client billings", "PHP 2,000.00"], ["Outstanding receivables", "PHP 1,500.00"],
  ]) {
    const card = dashboard.locator(".metric-card").filter({ has: review.getByText(label, { exact: true }) });
    await expect(card.getByText(amount, { exact: true })).toBeVisible();
  }
  const projectId = project.split("/").at(-1)!;
  for (const [name, path] of [
    ["Accounts payable", "/payables"], ["Accounts payable", "/payables/" + projectId],
    ["Cash advances", "/cash-advances"], ["Procurement", "/procurement"], ["Inventory", "/inventory"],
    ["Project controls", "/project-controls/" + projectId],
  ]) {
    await expect(page.getByRole("link", { name, exact: true })).toHaveCount(0);
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Page unavailable" })).toBeVisible();
  }

  await review.goto("/project-finance?project=" + projectId);
  await expect(review.getByRole("cell", { name: "-1,100.00", exact: true })).toBeVisible();
  for (const [format, signature] of [["PDF", "%PDF"], ["Excel", "PK"], ["CSV", '"Project"']]) {
    const path = (await review.getByRole("link", { name: "Export " + format }).getAttribute("href"))!;
    const response = await review.request.get(path);
    expect(response.status()).toBe(200);
    expect((await response.body()).subarray(0, signature.length).toString()).toBe(signature);
    expect((await sub.request.get(path)).status()).toBe(403);
  }

  await sub.goto("/notifications");
  await expect(sub.getByRole("link", { name: "Your expense was approved" })).toBeVisible();
  await sub.getByRole("button", { name: "Mark as read" }).first().click();
  await expect(sub.getByRole("heading", { name: "Notifications" })).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByLabel("Budget warning threshold (%)")).toHaveValue("80");
  await expect(sub.getByRole("link", { name: "System settings" })).toHaveCount(0);

  await sub.close();
  await review.close();
});

test("workspace navigation keeps the sidebar and header visible", async ({ page }) => {
  const admin = process.env.BOOTSTRAP_ADMIN_EMAIL;
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!admin || !password) throw new Error("Set bootstrap administrator credentials for the isolated E2E database.");

  let release!: () => void;
  let requested!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { requested = resolve; });
  await page.route(url => url.pathname === "/projects", async route => {
    if (!route.request().headers()["next-router-prefetch"]) {
      requested();
      await pending;
    }
    await route.continue();
  });
  await login(page, admin, password);
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  const header = page.getByRole("banner");
  try {
    await navigation.getByRole("link", { name: "Projects", exact: true }).click();
    await started;
    await expect(page.getByText("Loading page…", { exact: true })).toBeVisible();
    await expect(navigation).toBeVisible();
    await expect(header.getByRole("button", { name: "Sign out" })).toBeVisible();
  } finally {
    release();
  }
  await expect(page.getByRole("heading", { name: "Projects", exact: true })).toBeVisible();
});

test("report pages fit the viewport and keep mobile values labeled", async ({ page }) => {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL;
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!email || !password) throw new Error("Set credentials for the report layout test.");
  await login(page, email, password);
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ["/reports", "/project-finance", "/subcontractor-report"]) {
      await page.goto(path);
      const table = page.locator(".report-table:visible").first();
      await expect(table).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      if (width === 390) {
        for (const frame of await page.locator(".report-table:visible").all()) {
          expect(await frame.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
          await expect(frame.locator(".report-cell-label").first()).toBeVisible();
        }
      }
    }
  }
});

test("seeded demo accounts can sign in and see their role-specific workspace", async ({ browser }) => {
  test.skip(process.env.CCBM_DEMO_SEED !== "1", "Requires a database populated by the demo seed.");
  const accounts = [
    { email: "admin@siteledger.test", password: process.env.DEMO_ADMIN_PASSWORD, users: true, approvals: true },
    { email: "manager@siteledger.test", password: process.env.DEMO_MANAGER_PASSWORD, users: false, approvals: true },
    { email: "subcontractor@siteledger.test", password: process.env.DEMO_SUBCONTRACTOR_PASSWORD, users: false, approvals: false },
  ];

  for (const account of accounts) {
    if (!account.password) throw new Error("Set all three demo passwords.");
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await login(page, account.email, account.password);
      const nav = page.getByRole("navigation", { name: "Main navigation" });
      await expect(nav.getByRole("group", { name: "Administration" })).toHaveCount(Number(account.users));
      await expect(nav.getByRole("group", { name: "Financial operations" }).getByRole("link", { name: "Approvals" })).toHaveCount(Number(account.approvals));
      await expect(page.getByRole("link", { name: "Users", exact: true })).toHaveCount(Number(account.users));
      await expect(page.getByRole("link", { name: "Approvals", exact: true })).toHaveCount(Number(account.approvals));
      await page.goto("/projects?q=DEMO-001");
      await expect(page.getByRole("link", { name: "Quezon City Office Fit-Out" })).toBeVisible();
      await page.goto("/expenses");
      await expect(page.getByText("Demo Hardware", { exact: true })).toBeVisible();
      await page.setViewportSize({ width: 390, height: 844 });
      const toggle = page.getByRole("button", { name: "Menu", exact: true });
      await expect(nav).toBeHidden();
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      await nav.getByRole("group", { name: "Overview" }).getByRole("link", { name: "Dashboard" }).click();
      await expect(page).toHaveURL(/\/dashboard$/);
      await expect(nav).toBeHidden();
    } finally {
      await context.close();
    }
  }
});
