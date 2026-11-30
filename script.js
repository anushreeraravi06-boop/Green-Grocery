
/* =========================================
   GREENGROCER - MAIN JAVASCRIPT
   Sales | Stock | Credit | Reports | Login
========================================= */

"use strict";

/* =========================================
   1. STORAGE AND DATA
========================================= */

const STORAGE_KEY = "gg_final_v1";
const ACCOUNT_KEY = "gg_account_v1";

let db = loadDatabase();
let currentSalesView = "daily";
let currentReportMode = "daily";
let salesChart = null;

function emptyDatabase() {
  return {
    stock: [],
    sales: [],
    credits: [],
    paid: [],
    suppliers: []
  };
}

function loadDatabase() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved) return emptyDatabase();

    return {
      stock: Array.isArray(saved.stock) ? saved.stock : [],
      sales: Array.isArray(saved.sales) ? saved.sales : [],
      credits: Array.isArray(saved.credits) ? saved.credits : [],
      paid: Array.isArray(saved.paid) ? saved.paid : [],
      suppliers: Array.isArray(saved.suppliers) ? saved.suppliers : []
    };
  } catch (error) {
    console.error("Could not load shop data:", error);
    return emptyDatabase();
  }
}

function saveDatabase() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function loadAccount() {
  try {
    return JSON.parse(localStorage.getItem(ACCOUNT_KEY));
  } catch {
    return null;
  }
}

function saveAccount(account) {
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
}

function createId() {
  return Date.now().toString(36) +
    Math.random().toString(36).slice(2, 9);
}


/* =========================================
   2. COMMON HELPERS
========================================= */

function money(value) {
  return "₹" + Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function number(value) {
  return Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 3
  });
}

function localDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function monthKey(date = new Date()) {
  return localDateKey(date).slice(0, 7);
}

function dateKey(timestamp) {
  return localDateKey(new Date(timestamp));
}

function monthOf(timestamp) {
  return dateKey(timestamp).slice(0, 7);
}

function formatDate(timestamp) {
  return new Date(timestamp).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function safeText(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function exactProduct(name) {
  const normalized = String(name || "").trim().toLowerCase();
  return db.stock.find(
    product => product.name.trim().toLowerCase() === normalized
  );
}

function getTodaySales() {
  const today = localDateKey();
  return db.sales.filter(sale => dateKey(sale.date) === today);
}

function getMonthSales() {
  const currentMonth = monthKey();
  return db.sales.filter(sale => monthOf(sale.date) === currentMonth);
}

function totalAmount(records) {
  return records.reduce((sum, record) => sum + Number(record.amount || 0), 0);
}

function showToast(message, type = "success") {
  const container = document.getElementById("toastContainer");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast ${type === "success" ? "" : type}`;
  toast.textContent = message;

  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 3500);
}


/* =========================================
   3. PASSWORD HASHING
   Prototype-only local account storage.
========================================= */

async function hashPassword(password) {
  if (!window.crypto || !window.crypto.subtle) {
    throw new Error("Secure password hashing is unavailable in this browser.");
  }

  const data = new TextEncoder().encode(password);
  const hash = await crypto.subtle.digest("SHA-256", data);

  return Array.from(new Uint8Array(hash))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}


/* =========================================
   4. AUTHENTICATION
========================================= */

const authScreen = document.getElementById("authScreen");
const appScreen = document.getElementById("appScreen");

function showAuthSection(sectionId) {
  document.querySelectorAll("#authScreen .auth-card").forEach(section => {
    section.classList.add("hidden");
  });

  document.getElementById(sectionId)?.classList.remove("hidden");
}

function openApplication() {
  const account = loadAccount();

  if (!account) {
    authScreen.classList.remove("hidden");
    appScreen.classList.add("hidden");
    showAuthSection("registerSection");
    return;
  }

  authScreen.classList.add("hidden");
  appScreen.classList.remove("hidden");

  const name = account.name || "Shopkeeper";

  document.getElementById("sidebarShopName").textContent = name;
  document.getElementById("welcomeName").textContent = name;

  updateHeaderDate();
  refreshEverything();
  showPage("dashboard");
}

document.getElementById("showLogin").addEventListener("click", () => {
  showAuthSection("loginSection");
});

document.getElementById("showRegister").addEventListener("click", () => {
  showAuthSection("registerSection");
});

document.getElementById("showForgot").addEventListener("click", () => {
  showAuthSection("forgotSection");
});

document.getElementById("backToLogin").addEventListener("click", () => {
  showAuthSection("loginSection");
});


/* Registration */

document.getElementById("registerForm").addEventListener("submit", async event => {
  event.preventDefault();

  if (loadAccount()) {
    showToast("An account already exists in this browser. Please login.", "warning");
    showAuthSection("loginSection");
    return;
  }

  const name = document.getElementById("registerName").value.trim();
  const mobile = document.getElementById("registerMobile").value.trim();
  const password = document.getElementById("registerPassword").value;
  const confirmPassword = document.getElementById("confirmPassword").value;

  if (!name || !/^[0-9]{10}$/.test(mobile)) {
    showToast("Enter a valid name and 10-digit mobile number.", "error");
    return;
  }

  if (password.length < 6) {
    showToast("Password must contain at least 6 characters.", "error");
    return;
  }

  if (password !== confirmPassword) {
    showToast("Passwords do not match.", "error");
    return;
  }

  try {
    const passwordHash = await hashPassword(password);

    saveAccount({
      name,
      mobile,
      passwordHash,
      createdAt: Date.now()
    });

    db = emptyDatabase();
    saveDatabase();

    event.target.reset();
    showToast("Account created successfully!");
    openApplication();

  } catch (error) {
    showToast(error.message || "Registration failed.", "error");
  }
});


/* Login - password only */

document.getElementById("loginForm").addEventListener("submit", async event => {
  event.preventDefault();

  const account = loadAccount();
  const password = document.getElementById("loginPassword").value;

  if (!account) {
    showToast("Please register first.", "error");
    showAuthSection("registerSection");
    return;
  }

  try {
    const enteredHash = await hashPassword(password);

    if (enteredHash !== account.passwordHash) {
      showToast("Incorrect password. Please try again.", "error");
      return;
    }

    event.target.reset();
    db = loadDatabase();

    showToast("Login successful!");
    openApplication();

  } catch (error) {
    showToast(error.message || "Login failed.", "error");
  }
});


/* Forgot password */

document.getElementById("forgotForm").addEventListener("submit", event => {
  event.preventDefault();

  const account = loadAccount();
  const mobile = document.getElementById("forgotMobile").value.trim();

  if (!account || mobile !== account.mobile) {
    showToast("This mobile number is not registered.", "error");
    return;
  }

  showToast(
    "Mobile matched. Real OTP verification is not connected yet. Password cannot be reset securely in this prototype.",
    "warning"
  );
});


/* Logout */

document.getElementById("logoutBtn").addEventListener("click", () => {
  if (!confirm("Are you sure you want to logout?")) return;

  appScreen.classList.add("hidden");
  authScreen.classList.remove("hidden");

  document.getElementById("loginForm").reset();
  showAuthSection("loginSection");
});


/* =========================================
   5. HEADER DATE
========================================= */

function updateHeaderDate() {
  const now = new Date();

  document.getElementById("currentDate").textContent =
    now.toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });

  document.getElementById("headerDate").textContent =
    now.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
}


/* =========================================
   6. PAGE NAVIGATION
========================================= */

const pageNames = {
  dashboard: "Dashboard",
  sales: "Sales",
  stock: "Stock",
  credit: "Credit / Udhaar",
  reports: "Reports"
};

function showPage(pageName) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active-page");
    page.classList.add("hidden");
  });

  const selectedPage = document.getElementById(`${pageName}Page`);

  if (!selectedPage) return;

  selectedPage.classList.remove("hidden");
  selectedPage.classList.add("active-page");

  document.querySelectorAll(".nav-btn").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === pageName
    );
  });

  document.getElementById("pageTitle").textContent =
    pageNames[pageName] || "GreenGrocer";

  if (pageName === "reports") {
    renderReport();
    renderSalesChart();
  }

  if (pageName === "sales") {
    renderSales();
  }

  if (pageName === "stock") {
    renderStock();
  }

  if (pageName === "credit") {
    renderCredits();
  }
}

document.querySelectorAll(".nav-btn").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });
});

document.querySelectorAll("[data-go]").forEach(button => {
  button.addEventListener("click", () => {
    showPage(button.dataset.go);
  });
});


/* =========================================
   7. MODAL OPEN AND CLOSE
========================================= */

document.querySelectorAll("[data-open]").forEach(button => {
  button.addEventListener("click", () => {
    const modal = document.getElementById(button.dataset.open);
    if (modal) modal.classList.remove("hidden");

    updateProductDropdowns();
  });
});

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => {
    document.getElementById(button.dataset.close)?.classList.add("hidden");
  });
});

document.querySelectorAll(".modal").forEach(modal => {
  modal.addEventListener("click", event => {
    if (event.target === modal) {
      modal.classList.add("hidden");
    }
  });
});

function closeModal(id) {
  document.getElementById(id)?.classList.add("hidden");
}


/* =========================================
   8. PRODUCT DROPDOWNS
========================================= */

function updateProductDropdowns() {
  const options = db.stock.map(product => {
    return `<option value="${safeText(product.id)}">${safeText(product.name)} — Available: ${number(product.qty)}</option>`;
  }).join("");

  ["saleProduct", "creditProduct"].forEach(id => {
    const select = document.getElementById(id);
    if (!select) return;

    const previousValue = select.value;

    select.innerHTML =
      '<option value="">Choose a product</option>' + options;

    if (db.stock.some(product => product.id === previousValue)) {
      select.value = previousValue;
    }
  });
}


/* =========================================
   9. ADD STOCK
========================================= */

document.getElementById("stockForm").addEventListener("submit", event => {
  event.preventDefault();

  const name = document.getElementById("stockProductName").value.trim();
  const qty = Number(document.getElementById("stockQuantity").value);
  const buy = Number(document.getElementById("stockBuyPrice").value);
  const sell = Number(document.getElementById("stockSellPrice").value);
  const expiry = document.getElementById("stockExpiry").value;

  if (!name || !Number.isFinite(qty) || qty <= 0 ||
      !Number.isFinite(buy) || buy < 0 ||
      !Number.isFinite(sell) || sell <= 0) {
    showToast("Please enter valid product details.", "error");
    return;
  }

  const existing = exactProduct(name);

  if (existing) {
    showToast(
      "This product already exists. Use Supplier Purchase to add more stock without changing its prices.",
      "warning"
    );
    return;
  }

  db.stock.push({
    id: createId(),
    name,
    qty,
    buy,
    sell,
    expiry: expiry || "",
    createdAt: Date.now()
  });

  saveDatabase();

  event.target.reset();
  closeModal("stockModal");

  refreshEverything();
  showToast("Product added to stock successfully!");
});


/* =========================================
   10. ADD CASH SALE
========================================= */

document.getElementById("saleForm").addEventListener("submit", event => {
  event.preventDefault();

  const productId = document.getElementById("saleProduct").value;
  const qty = Number(document.getElementById("saleQuantity").value);
  const amount = Number(document.getElementById("saleAmount").value);

  const product = db.stock.find(item => item.id === productId);

  if (!product) {
    showToast("Product is not available in stock.", "error");
    return;
  }

  if (!Number.isFinite(qty) || qty <= 0 ||
      !Number.isFinite(amount) || amount <= 0) {
    showToast("Enter a valid quantity and amount.", "error");
    return;
  }

  if (qty > product.qty) {
    showToast(
      `Insufficient stock. Only ${number(product.qty)} available.`,
      "error"
    );
    return;
  }

  const sale = {
    id: createId(),
    productId: product.id,
    product: product.name,
    qty,
    amount,
    buy: product.buy,
    sell: product.sell,
    date: Date.now(),
    type: "cash"
  };

  product.qty = Math.max(0, product.qty - qty);
  db.sales.push(sale);

  saveDatabase();

  event.target.reset();
  closeModal("saleModal");

  refreshEverything();
  showToast("Sale recorded and stock updated!");
});


/* =========================================
   11. ADD CREDIT / UDHAAR
========================================= */

document.getElementById("creditForm").addEventListener("submit", event => {
  event.preventDefault();

  const customer = document.getElementById("creditCustomer").value.trim();
  const mobile = document.getElementById("creditMobile").value.trim();
  const productId = document.getElementById("creditProduct").value;
  const qty = Number(document.getElementById("creditQuantity").value);
  const amount = Number(document.getElementById("creditAmount").value);

  const product = db.stock.find(item => item.id === productId);

  if (!customer || !/^[0-9]{10}$/.test(mobile)) {
    showToast("Enter a valid customer name and mobile number.", "error");
    return;
  }

  if (!product) {
    showToast("Product is not available in stock.", "error");
    return;
  }

  if (!Number.isFinite(qty) || qty <= 0 ||
      !Number.isFinite(amount) || amount <= 0) {
    showToast("Enter a valid quantity and amount.", "error");
    return;
  }

  if (qty > product.qty) {
    showToast(
      `Insufficient stock. Only ${number(product.qty)} available.`,
      "error"
    );
    return;
  }

  const credit = {
    id: createId(),
    customer,
    mobile,
    productId: product.id,
    product: product.name,
    qty,
    amount,
    buy: product.buy,
    date: Date.now()
  };

  product.qty = Math.max(0, product.qty - qty);
  db.credits.push(credit);

  saveDatabase();

  event.target.reset();
  closeModal("creditModal");

  refreshEverything();
  showToast("Credit recorded and stock updated!");
});


/* =========================================
   12. MARK CREDIT AS PAID
========================================= */

function markCreditPaid(id) {
  const index = db.credits.findIndex(credit => credit.id === id);

  if (index === -1) return;

  const credit = db.credits[index];

  if (!confirm(`Mark ${credit.customer}'s ${money(credit.amount)} credit as paid?`)) {
    return;
  }

  db.credits.splice(index, 1);

  db.paid.push({
    ...credit,
    paidAt: Date.now()
  });

  saveDatabase();
  refreshEverything();

  showToast("Payment marked as paid!");
}

function renderCredits() {
  const pendingBody = document.getElementById("pendingCreditTable");
  const paidBody = document.getElementById("paidCreditTable");

  if (db.credits.length === 0) {
    pendingBody.innerHTML =
      '<tr><td colspan="7" class="empty-cell">No pending credits.</td></tr>';
  } else {
    pendingBody.innerHTML = db.credits
      .slice()
      .sort((a, b) => b.date - a.date)
      .map(credit => `
        <tr>
          <td>${safeText(credit.customer)}</td>
          <td>${safeText(credit.mobile)}</td>
          <td>${safeText(credit.product)}</td>
          <td>${number(credit.qty)}</td>
          <td>${money(credit.amount)}</td>
          <td>${formatDate(credit.date)} ${formatTime(credit.date)}</td>
          <td>
            <button class="paid-btn" data-paid-id="${safeText(credit.id)}">
              ✓ Paid
            </button>
          </td>
        </tr>
      `).join("");
  }

  if (db.paid.length === 0) {
    paidBody.innerHTML =
      '<tr><td colspan="6" class="empty-cell">No payments recorded yet.</td></tr>';
  } else {
    paidBody.innerHTML = db.paid
      .slice()
      .sort((a, b) => b.paidAt - a.paidAt)
      .map(credit => `
        <tr>
          <td>${safeText(credit.customer)}</td>
          <td>${safeText(credit.product)}</td>
          <td>${money(credit.amount)}</td>
          <td>${formatDate(credit.date)}</td>
          <td>${formatDate(credit.paidAt)} ${formatTime(credit.paidAt)}</td>
          <td><span class="status-badge status-paid">Paid</span></td>
        </tr>
      `).join("");
  }

  document.getElementById("creditPendingTotal").textContent =
    money(totalAmount(db.credits));

  document.getElementById("creditCustomerCount").textContent =
    new Set(db.credits.map(item => item.mobile)).size;

  document.getElementById("creditPaidTotal").textContent =
    money(totalAmount(db.paid));
}

document.addEventListener("click", event => {
  const button = event.target.closest("[data-paid-id]");
  if (button) markCreditPaid(button.dataset.paidId);
});


/* =========================================
   13. SUPPLIER PURCHASE
========================================= */

document.getElementById("supplierForm").addEventListener("submit", event => {
  event.preventDefault();

  const supplierName = document.getElementById("supplierName").value.trim();
  const productName = document.getElementById("supplierProduct").value.trim();
  const qty = Number(document.getElementById("supplierQuantity").value);
  const cost = Number(document.getElementById("supplierCost").value);
  const expiry = document.getElementById("supplierExpiry").value;
  const sellingPrice = Number(
    document.getElementById("supplierSellingPrice").value
  );

  if (!supplierName || !productName ||
      !Number.isFinite(qty) || qty <= 0 ||
      !Number.isFinite(cost) || cost <= 0) {
    showToast("Please enter valid supplier purchase details.", "error");
    return;
  }

  const existing = exactProduct(productName);
  let product;

  if (existing) {
    const oldQty = Number(existing.qty);
    const oldBuy = Number(existing.buy);
    const newAverageCost =
      ((oldQty * oldBuy) + cost) / (oldQty + qty);

    existing.qty = oldQty + qty;
    existing.buy = newAverageCost;

    if (expiry) {
      existing.expiry = expiry;
    }

    product = existing;

  } else {
    if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) {
      showToast(
        "Enter a selling price per unit when adding a new product.",
        "error"
      );
      return;
    }

    product = {
      id: createId(),
      name: productName,
      qty,
      buy: cost / qty,
      sell: sellingPrice,
      expiry: expiry || "",
      createdAt: Date.now()
    };

    db.stock.push(product);
  }

  db.suppliers.push({
    id: createId(),
    supplier: supplierName,
    product: product.name,
    productId: product.id,
    qty,
    cost,
    date: Date.now()
  });

  saveDatabase();

  event.target.reset();
  closeModal("supplierModal");

  refreshEverything();
  showToast("Supplier purchase recorded and stock increased!");
});


/* =========================================
   14. RENDER STOCK
========================================= */

function renderStock(searchTerm = "") {
  const body = document.getElementById("stockTable");
  const search = searchTerm.trim().toLowerCase();

  const products = db.stock.filter(product =>
    product.name.toLowerCase().includes(search)
  );

  if (products.length === 0) {
    body.innerHTML =
      '<tr><td colspan="6" class="empty-cell">No products found.</td></tr>';
  } else {
    body.innerHTML = products.map(product => {
      const expired = product.expiry &&
        product.expiry < localDateKey();

      const low = product.qty <= 5;

      let status = '<span class="status-badge status-good">In Stock</span>';

      if (expired) {
        status = '<span class="status-badge status-expired">Expired</span>';
      } else if (low) {
        status = '<span class="status-badge status-low">Low Stock</span>';
      }

      return `
        <tr>
          <td><strong>${safeText(product.name)}</strong></td>
          <td>${number(product.qty)}</td>
          <td>${money(product.buy)}</td>
          <td>${money(product.sell)}</td>
          <td>${product.expiry ? formatDate(new Date(product.expiry + "T00:00:00").getTime()) : "—"}</td>
          <td>${status}</td>
        </tr>
      `;
    }).join("");
  }

  document.getElementById("stockProductCount").textContent = db.stock.length;

  document.getElementById("totalStockUnits").textContent =
    number(db.stock.reduce((sum, product) => sum + Number(product.qty), 0));

  document.getElementById("lowStockCount").textContent =
    db.stock.filter(product => product.qty <= 5).length;

  document.getElementById("expiryCount").textContent =
    db.stock.filter(product =>
      product.expiry && product.expiry <= localDateKey()
    ).length;

  renderStockAlerts();
  renderStockPrediction();
  updateProductDropdowns();
}

document.getElementById("stockSearch").addEventListener("input", event => {
  renderStock(event.target.value);
});


/* =========================================
   15. STOCK ALERTS
========================================= */

function renderStockAlerts() {
  const container = document.getElementById("dashboardStockAlerts");
  const alerts = [];

  db.stock.forEach(product => {
    if (product.expiry && product.expiry <= localDateKey()) {
      alerts.push({
        message: `${product.name} has expired or expires today.`,
        type: "expiry-alert"
      });
    } else if (product.qty <= 5) {
      alerts.push({
        message: `${product.name}: only ${number(product.qty)} units left.`,
        type: ""
      });
    }
  });

  if (alerts.length === 0) {
    container.innerHTML =
      '<p class="empty-message">No stock alerts available.</p>';
    return;
  }

  container.innerHTML = alerts.map(alert => `
    <div class="alert-item ${alert.type}">
      ⚠ ${safeText(alert.message)}
    </div>
  `).join("");
}


/* =========================================
   16. STOCK PREDICTION
========================================= */

function renderStockPrediction() {
  const container = document.getElementById("stockPrediction");

  if (db.sales.length === 0) {
    container.innerHTML = `
      <p class="empty-message">
        Not enough sales history to predict stock requirements.
        Record sales first.
      </p>
    `;
    return;
  }

  const now = Date.now();
  const sevenDaysAgo = now - 7 * 24 * 60 * 60 * 1000;

  const recentSales = db.sales.filter(sale =>
    sale.date >= sevenDaysAgo && sale.date <= now
  );

  if (recentSales.length === 0) {
    container.innerHTML = `
      <p class="empty-message">
        No sales recorded in the last seven days.
        More recent data is needed for a prediction.
      </p>
    `;
    return;
  }

  const totals = {};

  recentSales.forEach(sale => {
    totals[sale.productId] =
      (totals[sale.productId] || 0) + Number(sale.qty);
  });

  const items = Object.entries(totals)
    .map(([productId, qty]) => {
      const product = db.stock.find(item => item.id === productId);

      if (!product) return null;

      const dailyAverage = qty / 7;
      const daysRemaining = dailyAverage > 0
        ? product.qty / dailyAverage
        : Infinity;

      return {
        name: product.name,
        qty: product.qty,
        dailyAverage,
        daysRemaining
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.daysRemaining - b.daysRemaining);

  if (items.length === 0) {
    container.innerHTML =
      '<p class="empty-message">No matching stock data available.</p>';
    return;
  }

  container.innerHTML = items.map(item => `
    <div class="prediction-item">
      <span>
        <strong>${safeText(item.name)}</strong><br>
        <small>
          Average sales: ${number(item.dailyAverage)} units/day
        </small>
      </span>
      <strong>
        ${Number.isFinite(item.daysRemaining)
          ? `${item.daysRemaining.toFixed(1)} days left`
          : "No recent demand"}
      </strong>
    </div>
  `).join("");
}


/* =========================================
   17. RENDER SUPPLIER PURCHASES
========================================= */

function renderSuppliers() {
  const body = document.getElementById("supplierTable");

  if (db.suppliers.length === 0) {
    body.innerHTML =
      '<tr><td colspan="5" class="empty-cell">No supplier purchases recorded.</td></tr>';
    return;
  }

  body.innerHTML = db.suppliers
    .slice()
    .sort((a, b) => b.date - a.date)
    .map(item => `
      <tr>
        <td>${safeText(item.supplier)}</td>
        <td>${safeText(item.product)}</td>
        <td>${number(item.qty)}</td>
        <td>${money(item.cost)}</td>
        <td>${formatDate(item.date)} ${formatTime(item.date)}</td>
      </tr>
    `).join("");
}


/* =========================================
   18. RENDER SALES
========================================= */

function getSalesForView() {
  if (currentSalesView === "daily") {
    return getTodaySales();
  }

  if (currentSalesView === "monthly") {
    return getMonthSales();
  }

  return db.sales;
}

function renderSales() {
  const records = getSalesForView()
    .slice()
    .sort((a, b) => b.date - a.date);

  const body = document.getElementById("salesTable");

  if (records.length === 0) {
    body.innerHTML =
      '<tr><td colspan="5" class="empty-cell">No sales recorded for this view.</td></tr>';
  } else {
    body.innerHTML = records.map(sale => `
      <tr>
        <td>${safeText(sale.product)}</td>
        <td>${number(sale.qty)}</td>
        <td>${money(sale.amount)}</td>
        <td>${formatDate(sale.date)}</td>
        <td>${formatTime(sale.date)}</td>
      </tr>
    `).join("");
  }

  document.getElementById("salesTableTotal").textContent =
    money(totalAmount(records));

  document.getElementById("salesTodayRevenue").textContent =
    money(totalAmount(getTodaySales()));

  document.getElementById("salesTodayCount").textContent =
    getTodaySales().length;

  document.getElementById("salesMonthRevenue").textContent =
    money(totalAmount(getMonthSales()));
}

document.querySelectorAll("[data-sales-view]").forEach(button => {
  button.addEventListener("click", () => {
    currentSalesView = button.dataset.salesView;

    document.querySelectorAll("[data-sales-view]").forEach(tab => {
      tab.classList.toggle("active", tab === button);
    });

    renderSales();
  });
});


/* =========================================
   19. REPORT GENERATION
========================================= */

function groupSales(records) {
  const groups = {};

  records.forEach(sale => {
    const key = sale.productId || sale.product;

    if (!groups[key]) {
      groups[key] = {
        product: sale.product,
        qty: 0,
        amount: 0,
        profit: 0
      };
    }

    groups[key].qty += Number(sale.qty);
    groups[key].amount += Number(sale.amount);

    groups[key].profit +=
      Number(sale.amount) - (Number(sale.buy) * Number(sale.qty));
  });

  return Object.values(groups).sort((a, b) => b.qty - a.qty);
}

function renderReport() {
  let records = [];

  if (currentReportMode === "daily") {
    const selectedDate =
      document.getElementById("reportDate").value || localDateKey();

    records = db.sales.filter(sale =>
      dateKey(sale.date) === selectedDate
    );

    document.getElementById("reportHeading").textContent =
      `Sales Report — ${selectedDate}`;

  } else {
    const selectedMonth =
      document.getElementById("reportMonth").value || monthKey();

    records = db.sales.filter(sale =>
      monthOf(sale.date) === selectedMonth
    );

    document.getElementById("reportHeading").textContent =
      `Monthly Sales Report — ${selectedMonth}`;
  }

  const groups = groupSales(records);

  const revenue = totalAmount(records);
  const transactions = records.length;
  const productsSold = records.reduce(
    (sum, sale) => sum + Number(sale.qty), 0
  );

  const profit = groups.reduce(
    (sum, group) => sum + group.profit, 0
  );

  document.getElementById("reportRevenue").textContent = money(revenue);
  document.getElementById("reportTransactions").textContent = transactions;
  document.getElementById("reportProductsSold").textContent = number(productsSold);
  document.getElementById("reportProfit").textContent = money(profit);
  document.getElementById("reportTableTotal").textContent = money(revenue);

  const body = document.getElementById("reportProductTable");

  if (groups.length === 0) {
    body.innerHTML =
      '<tr><td colspan="3" class="empty-cell">No sales found for this period.</td></tr>';
  } else {
    body.innerHTML = groups.map(group => `
      <tr>
        <td><strong>${safeText(group.product)}</strong></td>
        <td>${number(group.qty)}</td>
        <td>${money(group.amount)}</td>
      </tr>
    `).join("");
  }

  renderTopProducts(groups);
}

function renderTopProducts(groups) {
  const container = document.getElementById("topProductsList");

  if (groups.length === 0) {
    container.innerHTML =
      '<p class="empty-message">Sales data will appear here.</p>';
    return;
  }

  container.innerHTML = groups.slice(0, 5).map((group, index) => `
    <div class="top-product-item">
      <div class="top-product-rank">${index + 1}</div>

      <div class="top-product-info">
        <strong>${safeText(group.product)}</strong>
        <small>${number(group.qty)} units sold</small>
      </div>

      <div class="top-product-value">
        ${money(group.amount)}
      </div>
    </div>
  `).join("");
}


/* Report date and month controls */

document.getElementById("reportDate").value = localDateKey();
document.getElementById("reportMonth").value = monthKey();

document.getElementById("dateReportBtn").addEventListener("click", () => {
  currentReportMode = "daily";
  renderReport();
});

document.getElementById("monthReportBtn").addEventListener("click", () => {
  currentReportMode = "monthly";
  renderReport();
});


/* =========================================
   20. EXPORT REPORT TO CSV
========================================= */

document.getElementById("exportReportBtn").addEventListener("click", () => {
  let records = [];

  if (currentReportMode === "daily") {
    const selectedDate =
      document.getElementById("reportDate").value || localDateKey();

    records = db.sales.filter(sale =>
      dateKey(sale.date) === selectedDate
    );
  } else {
    const selectedMonth =
      document.getElementById("reportMonth").value || monthKey();

    records = db.sales.filter(sale =>
      monthOf(sale.date) === selectedMonth
    );
  }

  if (records.length === 0) {
    showToast("No report data available to export.", "warning");
    return;
  }

  const groups = groupSales(records);

  const rows = [
    ["Product", "Quantity Sold", "Amount Earned"],
    ...groups.map(group => [
      group.product,
      group.qty,
      group.amount.toFixed(2)
    ]),
    [],
    ["Total Revenue", "", totalAmount(records).toFixed(2)],
    ["Transactions", records.length, ""]
  ];

  const csv = rows.map(row =>
    row.map(value =>
      `"${String(value ?? "").replace(/"/g, '""')}"`
    ).join(",")
  ).join("\n");

  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `GreenGrocer-Report-${Date.now()}.csv`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);

  showToast("Report downloaded successfully!");
});


/* =========================================
   21. SALES CHART
========================================= */

function renderSalesChart() {
  const canvas = document.getElementById("salesChart");
  if (!canvas || typeof Chart === "undefined") return;

  const labels = [];
  const values = [];

  for (let i = 6; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);

    const key = localDateKey(date);

    const daySales = db.sales.filter(sale =>
      dateKey(sale.date) === key
    );

    labels.push(
      date.toLocaleDateString("en-IN", { weekday: "short" })
    );

    values.push(totalAmount(daySales));
  }

  if (salesChart) {
    salesChart.destroy();
  }

  salesChart = new Chart(canvas, {
    type: "bar",
    data: {
      labels,
      datasets: [{
        label: "Revenue",
        data: values,
        backgroundColor: "#91aa8c",
        borderRadius: 7,
        maxBarThickness: 45
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false
        }
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            callback: value => "₹" + value
          }
        }
      }
    }
  });
}


/* =========================================
   22. DASHBOARD
========================================= */

function renderDashboard() {
  const todaySales = getTodaySales();

  document.getElementById("todayRevenue").textContent =
    money(totalAmount(todaySales));

  document.getElementById("totalProducts").textContent =
    db.stock.length;

  document.getElementById("pendingCredit").textContent =
    money(totalAmount(db.credits));

  document.getElementById("todayTransactions").textContent =
    todaySales.length;

  const recent = db.sales
    .slice()
    .sort((a, b) => b.date - a.date)
    .slice(0, 5);

  const body = document.getElementById("recentSalesTable");

  if (recent.length === 0) {
    body.innerHTML =
      '<tr><td colspan="4" class="empty-cell">No sales recorded yet.</td></tr>';
  } else {
    body.innerHTML = recent.map(sale => `
      <tr>
        <td>${safeText(sale.product)}</td>
        <td>${number(sale.qty)}</td>
        <td>${money(sale.amount)}</td>
        <td>${formatTime(sale.date)}</td>
      </tr>
    `).join("");
  }
}


/* =========================================
   23. REFRESH ALL DATA
========================================= */

function refreshEverything() {
  saveDatabase();

  renderDashboard();
  renderSales();
  renderStock();
  renderCredits();
  renderSuppliers();
  renderReport();

  updateProductDropdowns();
}


/* =========================================
   24. START APPLICATION
========================================= */

document.addEventListener("DOMContentLoaded", () => {
  updateHeaderDate();
  openApplication();

  // Refresh the displayed date when the day changes
  setInterval(() => {
    updateHeaderDate();
    renderDashboard();
    renderSales();
  }, 60000);
});
