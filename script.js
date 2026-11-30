
"use strict";

/* =========================================
   GREENGROCER - COMPLETE JAVASCRIPT
========================================= */

const STORAGE_KEY = "gg_final_v1";
const ACCOUNT_KEY = "gg_account_v1";
const OLD_STORAGE_KEY = "greengrocer_complete"; 

let db = {
  stock: [],
  sales: [],
  credits: [],
  paid: [],
  suppliers: []
};

let currentUser = null;
let salesChart = null;
let mainRecognition = null;
let voiceIsListening = false;

const $ = id => document.getElementById(id);
const money = n => "₹" + (Number(n) || 0).toFixed(2);
const createId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const nowISO = () => new Date().toISOString();

const localDateKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const dateKey = value => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const monthKey = value => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const monthOf = monthKey;

const formatDate = value => {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("en-IN");
};

const formatTime = value => {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit"
  });
};

const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[c]);

const numberValue = id => Number($(id)?.value || 0);

const unitLabel = unit => ({
  packet: "packet",
  piece: "piece",
  kg: "kg",
  gram: "gram",
  litre: "litre",
  bottle: "bottle",
  box: "box",
  dozen: "dozen",
  bag: "bag",
  other: "unit"
}[unit] || unit || "unit");

/* DATABASE */

function saveDatabase() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    window.db = db;
  } catch (error) {
    console.error(error);
    alert("Unable to save data. Browser storage may be full.");
  }
}

function normalizeDatabase(data) {
  const result = {
    stock: Array.isArray(data?.stock) ? data.stock : [],
    sales: Array.isArray(data?.sales) ? data.sales : [],
    credits: Array.isArray(data?.credits) ? data.credits : [],
    paid: Array.isArray(data?.paid) ? data.paid : [],
    suppliers: Array.isArray(data?.suppliers) ? data.suppliers : []
  };

  result.stock = result.stock.map(p => ({
    ...p,
    id: p.id || createId(),
    name: p.name || p.productName || "Unnamed product",
    unit: p.unit || "piece",
    quantity: Number(p.quantity ?? p.stock ?? 0),
    purchasePrice: Number(p.purchasePrice ?? p.buyPrice ?? 0),
    sellingPrice: Number(p.sellingPrice ?? p.price ?? 0),
    expiry: p.expiry || ""
  }));

  result.sales = result.sales.map(s => {
    const product = result.stock.find(p =>
      p.id === s.productId ||
      p.name.toLowerCase() === String(s.productName || s.product || s.name || "").toLowerCase()
    );

    const quantity = Number(s.quantity ?? s.qty ?? 0);
    const unitPrice = Number(s.unitPrice ?? s.sellingPrice ?? s.price ?? 0);
    const rawDate = s.date || s.timestamp || s.createdAt || "";
    const date = rawDate && !Number.isNaN(new Date(rawDate).getTime())
      ? new Date(rawDate).toISOString()
      : "";

    return {
      ...s,
      id: s.id || createId(),
      productId: s.productId || product?.id || "",
      productName: s.productName || s.product || s.name || product?.name || "Unknown product",
      quantity,
      unit: s.unit || product?.unit || "piece",
      unitPrice,
      total: Number(s.total ?? s.amount ?? quantity * unitPrice),
      date
    };
  });

  result.credits = result.credits.map(c => ({
    ...c,
    id: c.id || createId(),
    customer: c.customer || c.customerName || "Customer",
    mobile: c.mobile || "",
    productName: c.productName || c.product || "Unknown product",
    quantity: Number(c.quantity ?? c.qty ?? 0),
    unit: c.unit || "piece",
    amount: Number(c.amount ?? c.total ?? 0),
    date: c.date || c.timestamp || nowISO()
  }));

  result.paid = result.paid.map(p => ({
    ...p,
    id: p.id || createId(),
    customer: p.customer || p.customerName || "Customer",
    amount: Number(p.amount ?? p.total ?? 0),
    paidDate: p.paidDate || p.date || nowISO()
  }));

  result.suppliers = result.suppliers.map(s => ({
    ...s,
    id: s.id || createId(),
    supplier: s.supplier || s.name || "Supplier",
    productName: s.productName || s.product || "Unknown product",
    quantity: Number(s.quantity ?? s.qty ?? 0),
    unit: s.unit || "piece",
    unitPrice: Number(s.unitPrice ?? s.price ?? 0),
    total: Number(s.total ?? s.amount ?? 0),
    date: s.date || nowISO()
  }));

  return result;
}

function loadDatabase() {
  let raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(OLD_STORAGE_KEY);

  if (raw) {
    try {
      db = normalizeDatabase(JSON.parse(raw));
    } catch (error) {
      console.error("Database loading error:", error);
    }
  }

  saveDatabase();
  window.db = db;
}

/* AUTHENTICATION */

function showAuthForm(formId) {
  ["loginForm", "registerForm", "forgotForm"].forEach(id => {
    $(id)?.classList.toggle("hidden", id !== formId);
  });
}

function showMessage(id, message, success = false) {
  const el = $(id);
  if (!el) return;
  el.textContent = message;
  el.style.color = success ? "#27804b" : "#c0392b";
}

function getAccount() {
  try {
    return JSON.parse(localStorage.getItem(ACCOUNT_KEY) || "null");
  } catch {
    return null;
  }
}

function openApplication(user) {
  currentUser = user;
  loadDatabase();

  $("authScreen")?.classList.add("hidden");
  $("appScreen")?.classList.remove("hidden");

  if ($("displayUserName")) {
    $("displayUserName").textContent = user.name || "Shopkeeper";
  }

  refreshEverything();
  showPage("dashboardPage");
}

$("showRegister")?.addEventListener("click", e => {
  e.preventDefault();
  showAuthForm("registerForm");
});

$("showLogin")?.addEventListener("click", e => {
  e.preventDefault();
  showAuthForm("loginForm");
});

$("forgotPasswordLink")?.addEventListener("click", e => {
  e.preventDefault();
  showAuthForm("forgotForm");
});

$("backToLogin")?.addEventListener("click", e => {
  e.preventDefault();
  showAuthForm("loginForm");
});

$("registerForm")?.addEventListener("submit", e => {
  e.preventDefault();

  const name = $("registerName").value.trim();
  const mobile = $("registerMobile").value.trim();
  const email = $("registerEmail").value.trim();
  const password = $("registerPassword").value;
  const confirm = $("confirmPassword").value;

  if (!name || !mobile || !password) {
    return showMessage("registerMessage", "Complete all required fields.");
  }

  if (!/^[6-9]\d{9}$/.test(mobile)) {
    return showMessage("registerMessage", "Enter a valid 10-digit Indian mobile number.");
  }

  if (password.length < 6) {
    return showMessage("registerMessage", "Password must contain at least 6 characters.");
  }

  if (password !== confirm) {
    return showMessage("registerMessage", "Passwords do not match.");
  }

  localStorage.setItem(ACCOUNT_KEY, JSON.stringify({
    name, mobile, email, password
  }));

  showMessage("registerMessage", "Account created. Please login.", true);
  $("registerForm").reset();

  setTimeout(() => showAuthForm("loginForm"), 700);
});

$("loginForm")?.addEventListener("submit", e => {
  e.preventDefault();

  const account = getAccount();
  const mobile = $("loginMobile").value.trim();
  const password = $("loginPassword").value;

  if (!account) {
    return showMessage("loginMessage", "Please register first.");
  }

  if (account.mobile !== mobile || account.password !== password) {
    return showMessage("loginMessage", "Incorrect mobile number or password.");
  }

  openApplication(account);
});

$("forgotForm")?.addEventListener("submit", e => {
  e.preventDefault();

  const account = getAccount();
  const email = $("forgotEmail").value.trim();

  if (!account?.email || account.email !== email) {
    return showMessage("forgotMessage", "No matching registered email found.");
  }

  showMessage("forgotMessage", "Password reset requires email authentication setup.");
});

$("googleLoginBtn")?.addEventListener("click", () => {
  alert("Google Sign-In requires authentication setup.");
});

$("logoutBtn")?.addEventListener("click", () => {
  currentUser = null;
  $("appScreen")?.classList.add("hidden");
  $("authScreen")?.classList.remove("hidden");
  showAuthForm("loginForm");
});

/* NAVIGATION */

function showPage(pageId) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.toggle("active-page", page.id === pageId);
  });

  document.querySelectorAll(".nav-btn").forEach(button => {
    button.classList.toggle("active", button.dataset.page === pageId);
  });

  const active = document.querySelector(`.nav-btn[data-page="${pageId}"]`);

  if ($("currentPageTitle")) {
    $("currentPageTitle").textContent = active?.textContent.trim() || "Dashboard";
  }

  refreshEverything();
}

document.querySelectorAll(".nav-btn").forEach(button => {
  button.addEventListener("click", () => showPage(button.dataset.page));
});

document.querySelectorAll("[data-open-page]").forEach(button => {
  button.addEventListener("click", () => showPage(button.dataset.openPage));
});

/* MODALS */

function openModal(id) {
  $(id)?.classList.remove("hidden");
  refreshProductOptions();
}

function closeModal(id) {
  $(id)?.classList.add("hidden");
}

document.querySelectorAll("[data-open-modal]").forEach(button => {
  button.addEventListener("click", () => openModal(button.dataset.openModal));
});

document.querySelectorAll("[data-close-modal]").forEach(button => {
  button.addEventListener("click", () => {
    button.closest(".modal")?.classList.add("hidden");
  });
});

document.querySelectorAll(".modal").forEach(modal => {
  modal.addEventListener("click", e => {
    if (e.target === modal) modal.classList.add("hidden");
  });
});

/* PRODUCTS */

function findProduct(id) {
  return db.stock.find(p => p.id === id);
}

function findProductByName(name) {
  return db.stock.find(p =>
    p.name.toLowerCase() === String(name).trim().toLowerCase()
  );
}

function refreshProductOptions() {
  ["saleProduct", "supplierProduct", "creditProduct"].forEach(id => {
    const select = $(id);
    if (!select) return;

    const oldValue = select.value;
    select.innerHTML = '<option value="">Select product</option>';

    db.stock.forEach(product => {
      const option = document.createElement("option");
      option.value = product.id;
      option.textContent = `${product.name} (${product.quantity} ${unitLabel(product.unit)})`;
      select.appendChild(option);
    });

    if (db.stock.some(p => p.id === oldValue)) select.value = oldValue;
  });
}

/* STOCK */

$("saveStockBtn")?.addEventListener("click", () => {
  const name = $("stockProductName").value.trim();
  const unit = $("stockUnit").value;
  const quantity = numberValue("stockQuantity");
  const purchasePrice = numberValue("stockPurchasePrice");
  const sellingPrice = numberValue("stockSellingPrice");
  const expiry = $("stockExpiry").value;

  if (!name) return alert("Enter product name.");
  if (!Number.isFinite(quantity) || quantity < 0) return alert("Enter valid quantity.");
  if (purchasePrice < 0 || sellingPrice <= 0) return alert("Enter valid prices.");

  if (findProductByName(name)) {
    return alert("Product already exists. Use Supplier Purchase to restock.");
  }

  db.stock.push({
    id: createId(), name, unit, quantity,
    purchasePrice, sellingPrice, expiry,
    createdAt: nowISO()
  });

  saveDatabase();
  $("stockModal").classList.add("hidden");

  ["stockProductName", "stockQuantity", "stockPurchasePrice", "stockSellingPrice", "stockExpiry"]
    .forEach(id => { if ($(id)) $(id).value = ""; });

  refreshEverything();
  alert("Product added successfully.");
});

/* SALES */

function updateSaleCalculation() {
  const product = findProduct($("saleProduct")?.value);
  const quantity = numberValue("saleQuantity");

  if (!product) {
    ["saleAvailableStock", "saleUnitPrice", "saleAmount"].forEach(id => {
      if ($(id)) $(id).value = "";
    });
    return;
  }

  $("saleAvailableStock").value = `${product.quantity} ${unitLabel(product.unit)}`;
  $("saleUnitPrice").value = money(product.sellingPrice);
  $("saleAmount").value = money(Math.max(0, quantity) * product.sellingPrice);
}

$("saleProduct")?.addEventListener("change", updateSaleCalculation);
$("saleQuantity")?.addEventListener("input", updateSaleCalculation);

$("saveSaleBtn")?.addEventListener("click", () => {
  const product = findProduct($("saleProduct").value);
  const quantity = numberValue("saleQuantity");

  if (!product) return alert("Select a product.");
  if (!Number.isFinite(quantity) || quantity <= 0) return alert("Enter valid quantity.");
  if (quantity > product.quantity) return alert("Not enough stock available.");

  const total = quantity * product.sellingPrice;

  if (!confirm(
    `Confirm sale?\n${product.name}\n${quantity} ${unitLabel(product.unit)}\n` +
    `${money(product.sellingPrice)} per unit\nTotal: ${money(total)}`
  )) return;

  product.quantity -= quantity;

  db.sales.push({
    id: createId(),
    productId: product.id,
    productName: product.name,
    quantity,
    unit: product.unit,
    unitPrice: product.sellingPrice,
    total,
    date: nowISO()
  });

  saveDatabase();
  $("saleModal").classList.add("hidden");
  $("saleQuantity").value = "";
  $("saleProduct").value = "";

  refreshEverything();
  alert("Sale recorded successfully.");
});

/* SUPPLIER */

function updateSupplierTotal() {
  if ($("supplierTotalCost")) {
    $("supplierTotalCost").value = money(
      numberValue("supplierQuantity") * numberValue("supplierUnitPrice")
    );
  }
}

$("supplierQuantity")?.addEventListener("input", updateSupplierTotal);
$("supplierUnitPrice")?.addEventListener("input", updateSupplierTotal);

$("saveSupplierBtn")?.addEventListener("click", () => {
  const supplier = $("supplierName").value.trim();
  const product = findProduct($("supplierProduct").value);
  const quantity = numberValue("supplierQuantity");
  const unitPrice = numberValue("supplierUnitPrice");
  const expiry = $("supplierExpiry").value;

  if (!supplier) return alert("Enter supplier name.");
  if (!product) return alert("Select product.");
  if (quantity <= 0 || unitPrice < 0) return alert("Enter valid quantity and price.");

  const total = quantity * unitPrice;

  if (!confirm(`Confirm purchase of ${quantity} ${unitLabel(product.unit)} ${product.name} for ${money(total)}?`)) return;

  const oldValue = product.quantity * product.purchasePrice;
  const newQuantity = product.quantity + quantity;

  product.purchasePrice = newQuantity > 0
    ? (oldValue + total) / newQuantity
    : unitPrice;

  product.quantity = newQuantity;
  if (expiry) product.expiry = expiry;

  db.suppliers.push({
    id: createId(), supplier,
    productId: product.id,
    productName: product.name,
    quantity, unit: product.unit,
    unitPrice, total, date: nowISO()
  });

  saveDatabase();
  $("supplierModal").classList.add("hidden");

  ["supplierName", "supplierQuantity", "supplierUnitPrice", "supplierExpiry"]
    .forEach(id => { if ($(id)) $(id).value = ""; });

  refreshEverything();
  alert("Supplier purchase recorded.");
});

/* CREDIT */

function updateCreditCalculation() {
  const product = findProduct($("creditProduct")?.value);
  const quantity = numberValue("creditQuantity");

  if ($("creditAmount")) {
    $("creditAmount").value = product
      ? money(quantity * product.sellingPrice)
      : "";
  }
}

$("creditProduct")?.addEventListener("change", updateCreditCalculation);
$("creditQuantity")?.addEventListener("input", updateCreditCalculation);

$("saveCreditBtn")?.addEventListener("click", () => {
  const customer = $("creditCustomer").value.trim();
  const mobile = $("creditMobile").value.trim();
  const product = findProduct($("creditProduct").value);
  const quantity = numberValue("creditQuantity");

  if (!customer) return alert("Enter customer name.");
  if (!product) return alert("Select product.");
  if (quantity <= 0) return alert("Enter valid quantity.");
  if (quantity > product.quantity) return alert("Not enough stock available.");
  if (mobile && !/^[6-9]\d{9}$/.test(mobile)) return alert("Enter valid mobile number.");

  const amount = quantity * product.sellingPrice;

  if (!confirm(`Record ${customer}'s credit of ${money(amount)}?`)) return;

  product.quantity -= quantity;

  db.credits.push({
    id: createId(), customer, mobile,
    productId: product.id,
    productName: product.name,
    quantity, unit: product.unit,
    amount, date: nowISO()
  });

  saveDatabase();
  $("creditModal").classList.add("hidden");

  ["creditCustomer", "creditMobile", "creditQuantity"]
    .forEach(id => { if ($(id)) $(id).value = ""; });

  refreshEverything();
  alert("Credit recorded.");
});

function markCreditPaid(id) {
  const index = db.credits.findIndex(c => c.id === id);
  if (index < 0) return;

  const credit = db.credits[index];

  if (!confirm(`Mark ${credit.customer}'s ${money(credit.amount)} credit as paid?`)) return;

  db.paid.push({
    ...credit,
    id: createId(),
    paidDate: nowISO()
  });

  db.credits.splice(index, 1);
  saveDatabase();
  refreshEverything();
  alert("Payment recorded.");
}

window.markCreditPaid = markCreditPaid;

/* REPORT CALCULATIONS */

function salesForDate(date) {
  return db.sales.filter(s => dateKey(s.date) === date);
}

function sumRevenue(sales) {
  return sales.reduce((sum, s) => sum + Number(s.total || 0), 0);
}

function sumQuantity(sales) {
  return sales.reduce((sum, s) => sum + Number(s.quantity || 0), 0);
}

function groupSales(sales) {
  const groups = {};

  sales.forEach(s => {
    const key = s.productId || s.productName;

    if (!groups[key]) {
      groups[key] = {
        name: s.productName,
        unit: s.unit || "piece",
        quantity: 0,
        revenue: 0
      };
    }

    groups[key].quantity += Number(s.quantity || 0);
    groups[key].revenue += Number(s.total || 0);
  });

  return Object.values(groups);
}

/* DASHBOARD */

function renderDashboard() {
  const selectedDate = $("dashboardDate")?.value || localDateKey();
  const dailySales = salesForDate(selectedDate);

  const monthlySales = db.sales.filter(s =>
    monthKey(s.date) === selectedDate.slice(0, 7)
  );

  if ($("dashRevenue")) $("dashRevenue").textContent = money(sumRevenue(dailySales));
  if ($("dashQuantity")) $("dashQuantity").textContent = `${sumQuantity(dailySales)} units`;
  if ($("dashTransactions")) $("dashTransactions").textContent = dailySales.length;
  if ($("dashMonthlyRevenue")) $("dashMonthlyRevenue").textContent = money(sumRevenue(monthlySales));

  if ($("currentDate")) {
    $("currentDate").textContent = new Date().toLocaleDateString("en-IN", { dateStyle: "full" });
  }

  const grouped = groupSales(dailySales);

  if ($("dashboardProductSales")) {
    $("dashboardProductSales").innerHTML = grouped.length
      ? grouped.map(p => `<tr><td>${escapeHTML(p.name)}</td><td>${p.quantity}</td><td>${escapeHTML(unitLabel(p.unit))}</td><td>${money(p.revenue)}</td></tr>`).join("")
      : '<tr><td colspan="4">No sales for this date.</td></tr>';
  }

  const recent = [...db.sales].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 8);

  if ($("recentSalesBody")) {
    $("recentSalesBody").innerHTML = recent.length
      ? recent.map(s => `<tr><td>${escapeHTML(s.productName)}</td><td>${s.quantity}</td><td>${escapeHTML(unitLabel(s.unit))}</td><td>${money(s.total)}</td><td>${formatDate(s.date)}</td></tr>`).join("")
      : '<tr><td colspan="5">No sales yet.</td></tr>';
  }

  const low = db.stock.filter(p => p.quantity <= 5);

  if ($("dashboardLowStock")) {
    $("dashboardLowStock").innerHTML = low.length
      ? low.map(p => `<p>${escapeHTML(p.name)} — ${p.quantity} ${escapeHTML(unitLabel(p.unit))}</p>`).join("")
      : "All products have sufficient stock.";
  }
}

/* SALES TABLE */

function renderSales() {
  const today = salesForDate(localDateKey());
  const month = db.sales.filter(s => monthKey(s.date) === monthKey(nowISO()));

  if ($("salesTodayRevenue")) $("salesTodayRevenue").textContent = money(sumRevenue(today));
  if ($("salesMonthRevenue")) $("salesMonthRevenue").textContent = money(sumRevenue(month));

  const sorted = [...db.sales].sort((a, b) => new Date(b.date) - new Date(a.date));

  if ($("salesTableBody")) {
    $("salesTableBody").innerHTML = sorted.length
      ? sorted.map(s => `<tr><td>${escapeHTML(s.productName)}</td><td>${s.quantity}</td><td>${escapeHTML(unitLabel(s.unit))}</td><td>${money(s.unitPrice)}</td><td>${money(s.total)}</td><td>${formatDate(s.date)}</td><td>${formatTime(s.date)}</td></tr>`).join("")
      : '<tr><td colspan="7">No sales recorded.</td></tr>';
  }
}

/* STOCK TABLE */

function renderStock() {
  if ($("totalProducts")) $("totalProducts").textContent = db.stock.length;

  if ($("totalStockUnits")) {
    $("totalStockUnits").textContent = db.stock.reduce((sum, p) => sum + Number(p.quantity || 0), 0);
  }

  if ($("stockLowCount")) {
    $("stockLowCount").textContent = db.stock.filter(p => p.quantity <= 5).length;
  }

  if ($("stockTableBody")) {
    $("stockTableBody").innerHTML = db.stock.length
      ? db.stock.map(p => `<tr><td>${escapeHTML(p.name)}</td><td>${escapeHTML(unitLabel(p.unit))}</td><td>${p.quantity}</td><td>${money(p.purchasePrice)}</td><td>${money(p.sellingPrice)}</td><td>${formatDate(p.expiry)}</td><td>${formatDate(p.createdAt)}</td></tr>`).join("")
      : '<tr><td colspan="7">No products added.</td></tr>';
  }
}

/* SMART STOCK */

function renderSmartStock() {
  const low = db.stock.filter(p => p.quantity > 0 && p.quantity <= 5);
  const out = db.stock.filter(p => p.quantity <= 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const expiring = db.stock.filter(p => {
    if (!p.expiry) return false;
    const days = (new Date(p.expiry + "T00:00:00") - today) / 86400000;
    return days <= 30;
  });

  if ($("smartLowCount")) $("smartLowCount").textContent = low.length;
  if ($("smartExpiryCount")) $("smartExpiryCount").textContent = expiring.length;
  if ($("smartOutCount")) $("smartOutCount").textContent = out.length;

  if ($("lowStockTableBody")) {
    $("lowStockTableBody").innerHTML = low.length
      ? low.map(p => `<tr><td>${escapeHTML(p.name)}</td><td>${p.quantity}</td><td>${escapeHTML(unitLabel(p.unit))}</td><td>Low stock</td></tr>`).join("")
      : '<tr><td colspan="4">No low stock products.</td></tr>';
  }

  if ($("expiryTableBody")) {
    $("expiryTableBody").innerHTML = expiring.length
      ? expiring.map(p => `<tr><td>${escapeHTML(p.name)}</td><td>${p.quantity}</td><td>${escapeHTML(unitLabel(p.unit))}</td><td>${formatDate(p.expiry)}</td><td>Check expiry</td></tr>`).join("")
      : '<tr><td colspan="5">No expiry alerts.</td></tr>';
  }

  if ($("stockPredictionBody")) {
    $("stockPredictionBody").innerHTML = db.stock.length
      ? db.stock.map(p => {
        const recent = db.sales.filter(s =>
          s.productId === p.id &&
          new Date(s.date) >= new Date(Date.now() - 30 * 86400000)
        );

        const average = sumQuantity(recent) / 30;
        const days = average > 0 ? Math.floor(p.quantity / average) : "—";

        return `<tr><td>${escapeHTML(p.name)}</td><td>${p.quantity}</td><td>${escapeHTML(unitLabel(p.unit))}</td><td>${average.toFixed(2)}</td><td>${days}</td></tr>`;
      }).join("")
      : '<tr><td colspan="5">No stock data.</td></tr>';
  }
}

/* SUPPLIER TABLE */

function renderSuppliers() {
  const rows = [...db.suppliers].sort((a, b) => new Date(b.date) - new Date(a.date));

  if ($("supplierTableBody")) {
    $("supplierTableBody").innerHTML = rows.length
      ? rows.map(s => `<tr><td>${escapeHTML(s.supplier)}</td><td>${escapeHTML(s.productName)}</td><td>${s.quantity}</td><td>${escapeHTML(unitLabel(s.unit))}</td><td>${money(s.unitPrice)}</td><td>${money(s.total)}</td><td>${formatDate(s.date)}</td></tr>`).join("")
      : '<tr><td colspan="7">No supplier purchases.</td></tr>';
  }
}

/* CREDIT TABLE */

function renderCredits() {
  const pending = db.credits.reduce((sum, c) => sum + Number(c.amount || 0), 0);
  const paid = db.paid.reduce((sum, c) => sum + Number(c.amount || 0), 0);

  if ($("pendingCreditAmount")) $("pendingCreditAmount").textContent = money(pending);
  if ($("paidCreditAmount")) $("paidCreditAmount").textContent = money(paid);
  if ($("creditCustomerCount")) $("creditCustomerCount").textContent = new Set(db.credits.map(c => c.customer)).size;

  if ($("creditTableBody")) {
    $("creditTableBody").innerHTML = db.credits.length
      ? db.credits.map(c => `<tr><td>${escapeHTML(c.customer)}</td><td>${escapeHTML(c.mobile)}</td><td>${escapeHTML(c.productName)}</td><td>${c.quantity}</td><td>${escapeHTML(unitLabel(c.unit))}</td><td>${money(c.amount)}</td><td>${formatDate(c.date)}</td><td><button onclick="markCreditPaid('${escapeHTML(c.id)}')">Mark Paid</button></td></tr>`).join("")
      : '<tr><td colspan="8">No pending credits.</td></tr>';
  }

  if ($("paidCreditTableBody")) {
    $("paidCreditTableBody").innerHTML = db.paid.length
      ? db.paid.map(c => `<tr><td>${escapeHTML(c.customer)}</td><td>${money(c.amount)}</td><td>${formatDate(c.paidDate)}</td></tr>`).join("")
      : '<tr><td colspan="3">No payments recorded.</td></tr>';
  }
}

/* REPORTS - DAILY / MONTHLY / YEARLY / ALL TIME */

function getFilteredSales() {
  const type = $("reportType")?.value || "all";

  if (type === "daily") {
    const selected = $("reportDate")?.value || localDateKey();
    return db.sales.filter(s => dateKey(s.date) === selected);
  }

  if (type === "monthly") {
    const selected = $("reportMonth")?.value || monthKey(nowISO());
    return db.sales.filter(s => monthKey(s.date) === selected);
  }

  if (type === "yearly") {
    const selected = String($("reportYear")?.value || new Date().getFullYear());
    return db.sales.filter(s => new Date(s.date).getFullYear().toString() === selected);
  }

  return [...db.sales];
}

function updateReportFilters() {
  const type = $("reportType")?.value || "all";

  $("dailyFilter")?.classList.toggle("hidden", type !== "daily");
  $("monthlyFilter")?.classList.toggle("hidden", type !== "monthly");
  $("yearlyFilter")?.classList.toggle("hidden", type !== "yearly");
}

function renderReport() {
  const sales = getFilteredSales();
  const grouped = groupSales(sales);

  if ($("reportRevenue")) $("reportRevenue").textContent = money(sumRevenue(sales));
  if ($("reportQuantity")) $("reportQuantity").textContent = `${sumQuantity(sales)} units`;
  if ($("reportTransactions")) $("reportTransactions").textContent = sales.length;

  if ($("reportTableBody")) {
    $("reportTableBody").innerHTML = grouped.length
      ? grouped.map(p => `<tr><td>${escapeHTML(p.name)}</td><td>${p.quantity}</td><td>${escapeHTML(unitLabel(p.unit))}</td><td>${money(p.revenue)}</td></tr>`).join("")
      : '<tr><td colspan="4">No sales in this period.</td></tr>';
  }

  const top = [...grouped].sort((a, b) => b.quantity - a.quantity).slice(0, 5);

  if ($("topProductsList")) {
    $("topProductsList").innerHTML = top.length
      ? top.map((p, i) => `<p>${i + 1}. ${escapeHTML(p.name)} — ${p.quantity} ${escapeHTML(unitLabel(p.unit))} — ${money(p.revenue)}</p>`).join("")
      : "No product sales yet.";
  }

  const daily = {};

  sales.forEach(s => {
    const key = dateKey(s.date);
    if (key) daily[key] = (daily[key] || 0) + Number(s.total || 0);
  });

  const labels = Object.keys(daily).sort();
  const canvas = $("salesChart");

  if (canvas && window.Chart) {
    if (salesChart) salesChart.destroy();

    salesChart = new Chart(canvas, {
      type: "bar",
      data: {
        labels,
        datasets: [{
          label: "Revenue",
          data: labels.map(k => daily[k]),
          borderWidth: 1
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        scales: { y: { beginAtZero: true } }
      }
    });
  }
}

$("reportType")?.addEventListener("change", () => {
  updateReportFilters();
  renderReport();
});

$("generateReportBtn")?.addEventListener("click", renderReport);

["reportDate", "reportMonth", "reportYear"].forEach(id => {
  $(id)?.addEventListener("change", renderReport);
});

/* EXPORT CSV */

$("exportReportBtn")?.addEventListener("click", () => {
  const grouped = groupSales(getFilteredSales());

  const rows = [
    ["Product", "Quantity", "Unit", "Revenue"],
    ...grouped.map(p => [p.name, p.quantity, unitLabel(p.unit), p.revenue])
  ];

  const csv = rows.map(row =>
    row.map(value => `"${String(value).replace(/"/g, '""')}"`).join(",")
  ).join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "GreenGrocer-Report.csv";
  link.click();

  URL.revokeObjectURL(url);
});

/* VOICE INPUT FOR FORM FIELDS */

function startFieldVoice(input) {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!Recognition) {
    return alert("Voice input requires Google Chrome.");
  }

  const recognition = new Recognition();
  recognition.lang = "en-IN";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  recognition.onresult = event => {
    const spoken = event.results[0][0].transcript.trim();

    if (input.tagName === "SELECT") {
      const match = [...input.options].find(o =>
        o.textContent.toLowerCase().includes(spoken.toLowerCase())
      );

      if (match) input.value = match.value;
      else alert("Product not found. Select manually.");
    } else if (input.type === "number") {
      input.value = spoken.replace(/[^\d.]/g, "");
    } else {
      input.value = spoken;
    }

    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };

  recognition.onerror = () => alert("Voice recognition failed. Try again.");
  recognition.start();
}

function addVoiceButton(inputId) {
  const input = $(inputId);
  if (!input || input.dataset.voiceAdded) return;

  input.dataset.voiceAdded = "true";

  const wrapper = document.createElement("div");
  wrapper.style.display = "flex";
  wrapper.style.alignItems = "center";
  wrapper.style.gap = "6px";
  wrapper.style.width = "100%";

  input.parentNode.insertBefore(wrapper, input);
  wrapper.appendChild(input);

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "🎙";
  button.title = "Speak to fill this field";
  button.style.padding = "9px";
  button.style.borderRadius = "8px";

  wrapper.appendChild(button);
  button.addEventListener("click", () => startFieldVoice(input));
}

[
  "saleProduct", "saleQuantity",
  "stockProductName", "stockQuantity",
  "stockPurchasePrice", "stockSellingPrice",
  "supplierName", "supplierProduct",
  "supplierQuantity", "supplierUnitPrice",
  "creditCustomer", "creditMobile",
  "creditProduct", "creditQuantity"
].forEach(addVoiceButton);

/* MAIN VOICE ASSISTANT */

function speakVoiceResponse(message) {
  if (!("speechSynthesis" in window)) return;

  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(String(message));
  utterance.lang = "en-IN";
  utterance.rate = 0.95;

  window.speechSynthesis.speak(utterance);
}

$("openVoiceAssistant")?.addEventListener("click", () => {
  openModal("voiceModal");
});

$("startVoiceBtn")?.addEventListener("click", () => {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!Recognition) {
    $("voiceStatus").textContent = "Use Google Chrome for voice recognition.";
    return;
  }

  if (voiceIsListening) return;

  mainRecognition = new Recognition();
  mainRecognition.lang = "en-IN";
  mainRecognition.interimResults = false;
  mainRecognition.maxAlternatives = 1;

  mainRecognition.onstart = () => {
    voiceIsListening = true;
    $("voiceStatus").textContent = "Listening... Speak now.";
  };

  mainRecognition.onresult = async event => {
    const transcript = event.results[0][0].transcript.trim();

    $("voiceTranscript").textContent = transcript;
    $("voiceStatus").textContent = "Processing...";

    if (typeof window.shopAIReply === "function") {
      try {
        const response = await window.shopAIReply(transcript);

        const answer = typeof response === "string"
          ? response
          : response?.reply || response?.message || "";

        $("voiceResponse").textContent = answer ||
          "Request sent to ShopAI. Check the ShopAI chat for the answer.";

        if (answer) speakVoiceResponse(answer);
      } catch (error) {
        console.error(error);
        $("voiceResponse").textContent = "Could not process your request.";
      }
    } else {
      $("voiceResponse").textContent =
        "ShopAI is not connected. Check shopai.js.";
    }
  };

  mainRecognition.onerror = event => {
    voiceIsListening = false;

    $("voiceStatus").textContent =
      event.error === "not-allowed"
        ? "Microphone permission denied. Allow it in Chrome."
        : "Voice error: " + event.error;
  };

  mainRecognition.onend = () => {
    voiceIsListening = false;
    if ($("voiceStatus")) $("voiceStatus").textContent = "Listening stopped.";
  };

  try {
    mainRecognition.start();
  } catch (error) {
    voiceIsListening = false;
    $("voiceStatus").textContent = "Could not start microphone. Try again.";
  }
});

$("stopVoiceBtn")?.addEventListener("click", () => {
  if (mainRecognition && voiceIsListening) mainRecognition.stop();
  window.speechSynthesis?.cancel();

  if ($("voiceStatus")) $("voiceStatus").textContent = "Voice assistant stopped.";
});

/* SHOPAI PANEL */

$("shopAIFloatingBtn")?.addEventListener("click", () => {
  $("shopAIPanel")?.classList.remove("hidden");
});

$("closeShopAI")?.addEventListener("click", () => {
  $("shopAIPanel")?.classList.add("hidden");
});

/* GLOBAL REFRESH */

function refreshEverything() {
  refreshProductOptions();
  renderDashboard();
  renderSales();
  renderStock();
  renderSmartStock();
  renderSuppliers();
  renderCredits();
  updateReportFilters();
  renderReport();
  updateSaleCalculation();
  updateSupplierTotal();
  updateCreditCalculation();
}

$("dashboardDate")?.addEventListener("change", renderDashboard);

/* SHOPAI COMPATIBILITY */

window.db = db;
window.money = money;
window.createId = createId;
window.localDateKey = localDateKey;
window.dateKey = dateKey;
window.monthOf = monthOf;
window.monthKey = monthKey;
window.groupSales = groupSales;
window.refreshEverything = refreshEverything;
window.saveDatabase = saveDatabase;
window.unitLabel = unitLabel;

/* INITIALIZE */

(function initialize() {
  const today = localDateKey();

  if ($("dashboardDate")) $("dashboardDate").value = today;
  if ($("reportDate")) $("reportDate").value = today;
  if ($("reportMonth")) $("reportMonth").value = monthKey(nowISO());
  if ($("reportYear")) $("reportYear").value = new Date().getFullYear();

  updateReportFilters();

  const account = getAccount();

  if (account) {
    openApplication(account);
  } else {
    $("authScreen")?.classList.remove("hidden");
    $("appScreen")?.classList.add("hidden");
    showAuthForm("loginForm");
  }
})();
