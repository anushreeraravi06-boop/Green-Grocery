
/* =====================================================
   GREENGROCER - COMPLETE APPLICATION
   Sales | Stock | Smart Stock | Supplier
   Credit | Reports | Voice Input | ShopAI
===================================================== */

"use strict";

/* ================= STORAGE ================= */

const STORAGE_KEY = "gg_final_v1";
const ACCOUNT_KEY = "gg_account_v1";

let db = {
  stock: [],
  sales: [],
  credits: [],
  paid: [],
  suppliers: []
};

let salesChart = null;

function saveDatabase() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function loadDatabase() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved) {
      db = {
        stock: saved.stock || [],
        sales: saved.sales || [],
        credits: saved.credits || [],
        paid: saved.paid || [],
        suppliers: saved.suppliers || []
      };
    }
  } catch (error) {
    console.error("Database loading error:", error);
  }
}

function createId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function money(value) {
  return "₹" + Number(value || 0).toFixed(2);
}

function localDateKey(value = new Date()) {
  const d = new Date(value);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function dateKey(timestamp) {
  return localDateKey(timestamp);
}

function monthOf(timestamp) {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthKey(value = new Date()) {
  return monthOf(value);
}

function formatDate(timestamp) {
  return new Date(timestamp).toLocaleDateString("en-IN");
}

function formatTime(timestamp) {
  return new Date(timestamp).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit"
  });
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function numberValue(id) {
  return Number(document.getElementById(id)?.value || 0);
}

function getProduct(id) {
  return db.stock.find(product => product.id === id);
}


/* ================= AUTHENTICATION ================= */

const authScreen = document.getElementById("authScreen");
const appScreen = document.getElementById("appScreen");

function showAuthForm(formId) {
  ["registerForm", "loginForm", "forgotForm"].forEach(id => {
    document.getElementById(id)?.classList.toggle("hidden", id !== formId);
  });
}

document.getElementById("showLogin").onclick = event => {
  event.preventDefault();
  showAuthForm("loginForm");
};

document.getElementById("showRegister").onclick = event => {
  event.preventDefault();
  showAuthForm("registerForm");
};

document.getElementById("showForgot").onclick = event => {
  event.preventDefault();
  showAuthForm("forgotForm");
};

document.getElementById("backToLogin").onclick = event => {
  event.preventDefault();
  showAuthForm("loginForm");
};

async function hashPassword(password) {
  if (window.crypto?.subtle) {
    const bytes = new TextEncoder().encode(password);
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hash))
      .map(byte => byte.toString(16).padStart(2, "0"))
      .join("");
  }

  return password;
}

document.getElementById("registerForm").addEventListener("submit", async event => {
  event.preventDefault();

  const name = document.getElementById("regName").value.trim();
  const mobile = document.getElementById("regMobile").value.trim();
  const password = document.getElementById("regPassword").value;
  const confirm = document.getElementById("regConfirmPassword").value;

  if (!/^\d{10}$/.test(mobile)) {
    alert("Enter a valid 10-digit mobile number.");
    return;
  }

  if (password.length < 6) {
    alert("Password must contain at least 6 characters.");
    return;
  }

  if (password !== confirm) {
    alert("Passwords do not match.");
    return;
  }

  if (localStorage.getItem(ACCOUNT_KEY)) {
    alert("An account already exists in this browser. Please log in.");
    showAuthForm("loginForm");
    return;
  }

  const account = {
    name,
    mobile,
    password: await hashPassword(password)
  };

  localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account));
  openApplication();
});

document.getElementById("loginForm").addEventListener("submit", async event => {
  event.preventDefault();

  const account = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || "null");

  if (!account) {
    alert("No account found. Please register first.");
    showAuthForm("registerForm");
    return;
  }

  const password = await hashPassword(
    document.getElementById("loginPassword").value
  );

  if (password !== account.password) {
    alert("Incorrect password.");
    return;
  }

  openApplication();
});

document.getElementById("forgotForm").addEventListener("submit", event => {
  event.preventDefault();

  const account = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || "null");
  const mobile = document.getElementById("forgotMobile").value.trim();

  if (!account || account.mobile !== mobile) {
    alert("Mobile number does not match the registered account.");
    return;
  }

  alert(
    "Your mobile number is verified locally. Real OTP delivery and secure password reset require a backend and SMS service."
  );
});

function openApplication() {
  loadDatabase();

  authScreen.classList.add("hidden");
  appScreen.classList.remove("hidden");

  const account = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || "null");

  document.getElementById("shopkeeperName").textContent =
    account?.name || "Shopkeeper";

  showPage("dashboardPage");
  refreshEverything();
}

document.getElementById("logoutBtn").addEventListener("click", () => {
  if (confirm("Are you sure you want to logout?")) {
    appScreen.classList.add("hidden");
    authScreen.classList.remove("hidden");
    document.getElementById("loginPassword").value = "";
    showAuthForm("loginForm");
  }
});


/* ================= NAVIGATION ================= */

const pageTitles = {
  dashboardPage: "Dashboard",
  salesPage: "Sales",
  stockPage: "Stock",
  smartStockPage: "Smart Stock",
  supplierPage: "Supplier",
  creditPage: "Credit / Udhaar",
  reportsPage: "Reports"
};

function showPage(pageId) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.toggle("active-page", page.id === pageId);
    page.classList.toggle("hidden", page.id !== pageId);
  });

  document.querySelectorAll(".nav-btn").forEach(button => {
    button.classList.toggle("active", button.dataset.page === pageId);
  });

  document.getElementById("pageTitle").textContent =
    pageTitles[pageId] || "GreenGrocer";

  refreshEverything();
}

document.querySelectorAll(".nav-btn, .quick-actions button, [data-page]")
  .forEach(button => {
    button.addEventListener("click", () => {
      if (button.dataset.page) showPage(button.dataset.page);
    });
  });


/* ================= MODALS ================= */

function openModal(id) {
  document.getElementById(id)?.classList.remove("hidden");
}

function closeModal(id) {
  document.getElementById(id)?.classList.add("hidden");
}

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => closeModal(button.dataset.close));
});

document.querySelectorAll(".modal").forEach(modal => {
  modal.addEventListener("click", event => {
    if (event.target === modal) modal.classList.add("hidden");
  });
});

document.getElementById("openSaleModal").onclick = () => {
  refreshProductOptions();
  document.getElementById("saleForm").reset();
  document.getElementById("saleAvailableStock").value = "";
  document.getElementById("saleUnitPrice").value = "";
  document.getElementById("saleAmount").value = "";
  openModal("saleModal");
};

document.getElementById("openStockModal").onclick = () => {
  document.getElementById("stockForm").reset();
  openModal("stockModal");
};

document.getElementById("openSupplierModal").onclick = () => {
  refreshProductOptions();
  document.getElementById("supplierForm").reset();
  document.getElementById("supplierTotalCost").value = "";
  openModal("supplierModal");
};

document.getElementById("openCreditModal").onclick = () => {
  refreshProductOptions();
  document.getElementById("creditForm").reset();
  document.getElementById("creditAmount").value = "";
  openModal("creditModal");
};


/* ================= PRODUCT OPTIONS ================= */

function refreshProductOptions() {
  const options = db.stock.map(product =>
    `<option value="${escapeHTML(product.id)}">${escapeHTML(product.name)}</option>`
  ).join("");

  ["saleProduct", "supplierProduct", "creditProduct"].forEach(id => {
    const select = document.getElementById(id);
    if (!select) return;

    const previousValue = select.value;
    const placeholder = id === "supplierProduct"
      ? "Select product"
      : "Choose a product";

    select.innerHTML =
      `<option value="">${placeholder}</option>${options}`;

    if (db.stock.some(p => p.id === previousValue)) {
      select.value = previousValue;
    }
  });
}


/* ================= STOCK MANAGEMENT ================= */

document.getElementById("stockForm").addEventListener("submit", event => {
  event.preventDefault();

  const name = document.getElementById("stockProductName").value.trim();
  const quantity = numberValue("stockQuantity");
  const purchasePrice = numberValue("stockPurchasePrice");
  const sellingPrice = numberValue("stockSellingPrice");
  const expiry = document.getElementById("stockExpiry").value;

  if (!name || quantity <= 0 || purchasePrice < 0 || sellingPrice <= 0) {
    alert("Enter valid product details.");
    return;
  }

  const duplicate = db.stock.some(p =>
    p.name.toLowerCase() === name.toLowerCase()
  );

  if (duplicate) {
    alert("This product already exists. Use Supplier Purchase to add more stock.");
    return;
  }

  db.stock.push({
    id: createId(),
    name,
    quantity,
    purchasePrice,
    sellingPrice,
    expiry,
    createdAt: Date.now(),
    lowStockLimit: 5
  });

  saveDatabase();
  closeModal("stockModal");
  refreshEverything();

  alert("Product added successfully!");
});


/* ================= SALES ================= */

const saleProduct = document.getElementById("saleProduct");

saleProduct.addEventListener("change", updateSaleCalculation);
document.getElementById("saleQuantity")
  .addEventListener("input", updateSaleCalculation);

function updateSaleCalculation() {
  const product = getProduct(saleProduct.value);
  const quantity = numberValue("saleQuantity");

  document.getElementById("saleAvailableStock").value =
    product ? product.quantity : "";

  document.getElementById("saleUnitPrice").value =
    product ? money(product.sellingPrice) : "";

  document.getElementById("saleAmount").value =
    product && quantity > 0
      ? (quantity * product.sellingPrice).toFixed(2)
      : "";
}

document.getElementById("saleForm").addEventListener("submit", event => {
  event.preventDefault();

  const product = getProduct(saleProduct.value);
  const quantity = numberValue("saleQuantity");

  if (!product) {
    alert("Please select a valid product.");
    return;
  }

  if (quantity <= 0) {
    alert("Enter a valid quantity.");
    return;
  }

  if (quantity > product.quantity) {
    alert(`Only ${product.quantity} units are available.`);
    return;
  }

  const total = quantity * product.sellingPrice;

  if (!confirm(
    `Record ${quantity} units of ${product.name} for ${money(total)}?`
  )) return;

  product.quantity -= quantity;

  db.sales.push({
    id: createId(),
    productId: product.id,
    productName: product.name,
    quantity,
    unitPrice: product.sellingPrice,
    amount: total,
    costPrice: product.purchasePrice,
    timestamp: Date.now()
  });

  saveDatabase();
  closeModal("saleModal");
  refreshEverything();

  alert("Sale recorded successfully!");
});


/* ================= SUPPLIER PURCHASE ================= */

document.getElementById("supplierProduct")
  .addEventListener("change", updateSupplierCalculation);

document.getElementById("supplierQuantity")
  .addEventListener("input", updateSupplierCalculation);

document.getElementById("supplierUnitPrice")
  .addEventListener("input", updateSupplierCalculation);

function updateSupplierCalculation() {
  const quantity = numberValue("supplierQuantity");
  const price = numberValue("supplierUnitPrice");

  document.getElementById("supplierTotalCost").value =
    quantity > 0 && price >= 0
      ? (quantity * price).toFixed(2)
      : "";
}

document.getElementById("supplierForm").addEventListener("submit", event => {
  event.preventDefault();

  const supplier = document.getElementById("supplierName").value.trim();
  const product = getProduct(document.getElementById("supplierProduct").value);
  const quantity = numberValue("supplierQuantity");
  const unitPrice = numberValue("supplierUnitPrice");
  const expiry = document.getElementById("supplierExpiry").value;

  if (!supplier || !product || quantity <= 0 || unitPrice < 0) {
    alert("Please enter valid supplier purchase details.");
    return;
  }

  const totalCost = quantity * unitPrice;

  if (!confirm(
    `Add ${quantity} units of ${product.name} from ${supplier} for ${money(totalCost)}?`
  )) return;

  const oldQuantity = product.quantity;
  const newQuantity = oldQuantity + quantity;

  product.purchasePrice =
    newQuantity > 0
      ? ((oldQuantity * product.purchasePrice) + (quantity * unitPrice)) / newQuantity
      : unitPrice;

  product.quantity = newQuantity;

  if (expiry) product.expiry = expiry;

  db.suppliers.push({
    id: createId(),
    supplier,
    productId: product.id,
    productName: product.name,
    quantity,
    unitPrice,
    totalCost,
    timestamp: Date.now()
  });

  saveDatabase();
  closeModal("supplierModal");
  refreshEverything();

  alert("Supplier purchase saved and stock updated!");
});


/* ================= CREDIT / UDHAR ================= */

document.getElementById("creditProduct")
  .addEventListener("change", updateCreditCalculation);

document.getElementById("creditQuantity")
  .addEventListener("input", updateCreditCalculation);

function updateCreditCalculation() {
  const product = getProduct(document.getElementById("creditProduct").value);
  const quantity = numberValue("creditQuantity");

  document.getElementById("creditAmount").value =
    product && quantity > 0
      ? (quantity * product.sellingPrice).toFixed(2)
      : "";
}

document.getElementById("creditForm").addEventListener("submit", event => {
  event.preventDefault();

  const customer = document.getElementById("creditCustomer").value.trim();
  const mobile = document.getElementById("creditMobile").value.trim();
  const product = getProduct(document.getElementById("creditProduct").value);
  const quantity = numberValue("creditQuantity");

  if (!customer || !/^\d{10}$/.test(mobile) || !product || quantity <= 0) {
    alert("Please enter valid customer and product details.");
    return;
  }

  if (quantity > product.quantity) {
    alert(`Only ${product.quantity} units are available.`);
    return;
  }

  const amount = quantity * product.sellingPrice;

  if (!confirm(
    `Record ${customer}'s credit of ${money(amount)}?`
  )) return;

  product.quantity -= quantity;

  db.credits.push({
    id: createId(),
    customer,
    mobile,
    productId: product.id,
    productName: product.name,
    quantity,
    amount,
    timestamp: Date.now()
  });

  saveDatabase();
  closeModal("creditModal");
  refreshEverything();

  alert("Credit recorded successfully!");
});


/* ================= CREDIT PAYMENT ================= */

function markCreditPaid(id) {
  const index = db.credits.findIndex(item => item.id === id);
  if (index === -1) return;

  const credit = db.credits[index];

  if (!confirm(
    `Mark ${credit.customer}'s ${money(credit.amount)} credit as paid?`
  )) return;

  db.paid.push({
    ...credit,
    paidAt: Date.now()
  });

  db.credits.splice(index, 1);

  saveDatabase();
  refreshEverything();
}

window.markCreditPaid = markCreditPaid;


/* ================= DASHBOARD ================= */

function renderDashboard() {
  const today = localDateKey();

  const todaySales = db.sales.filter(s =>
    dateKey(s.timestamp) === today
  );

  const todayRevenue = todaySales.reduce((sum, s) => sum + s.amount, 0);

  const pending = db.credits.reduce((sum, c) => sum + c.amount, 0);

  document.getElementById("todayRevenue").textContent = money(todayRevenue);
  document.getElementById("todayTransactions").textContent = todaySales.length;
  document.getElementById("totalProducts").textContent = db.stock.length;
  document.getElementById("pendingCredit").textContent = money(pending);

  document.getElementById("currentDate").textContent =
    new Date().toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });

  const recent = [...db.sales]
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 5);

  document.getElementById("recentSalesBody").innerHTML =
    recent.length
      ? recent.map(s => `
        <tr>
          <td>${escapeHTML(s.productName)}</td>
          <td>${s.quantity}</td>
          <td>${money(s.amount)}</td>
          <td>${formatDate(s.timestamp)} ${formatTime(s.timestamp)}</td>
        </tr>
      `).join("")
      : `<tr><td colspan="4">No sales recorded yet.</td></tr>`;
}


/* ================= SALES TABLE ================= */

function renderSales() {
  const today = localDateKey();
  const month = monthKey();

  const todaySales = db.sales.filter(s => dateKey(s.timestamp) === today);
  const monthSales = db.sales.filter(s => monthOf(s.timestamp) === month);

  document.getElementById("salesTodayRevenue").textContent =
    money(todaySales.reduce((sum, s) => sum + s.amount, 0));

  document.getElementById("salesMonthRevenue").textContent =
    money(monthSales.reduce((sum, s) => sum + s.amount, 0));

  const rows = [...db.sales].sort((a, b) => b.timestamp - a.timestamp);

  document.getElementById("salesTableBody").innerHTML =
    rows.length
      ? rows.map(s => `
        <tr>
          <td>${escapeHTML(s.productName)}</td>
          <td>${s.quantity}</td>
          <td>${money(s.unitPrice)}</td>
          <td>${money(s.amount)}</td>
          <td>${formatDate(s.timestamp)}</td>
          <td>${formatTime(s.timestamp)}</td>
        </tr>
      `).join("")
      : `<tr><td colspan="6">No sales available.</td></tr>`;
}


/* ================= STOCK TABLE ================= */

function renderStock() {
  document.getElementById("stockProductCount").textContent = db.stock.length;

  document.getElementById("totalStockUnits").textContent =
    db.stock.reduce((sum, p) => sum + p.quantity, 0);

  document.getElementById("lowStockCount").textContent =
    db.stock.filter(p => p.quantity <= p.lowStockLimit).length;

  document.getElementById("stockTableBody").innerHTML =
    db.stock.length
      ? db.stock.map(p => `
        <tr>
          <td>${escapeHTML(p.name)}</td>
          <td>${p.quantity}</td>
          <td>${money(p.purchasePrice)}</td>
          <td>${money(p.sellingPrice)}</td>
          <td>${p.expiry ? escapeHTML(p.expiry) : "Not specified"}</td>
          <td>${formatDate(p.createdAt)}</td>
        </tr>
      `).join("")
      : `<tr><td colspan="6">No products added yet.</td></tr>`;
}


/* ================= SMART STOCK ================= */

function renderSmartStock() {
  const low = db.stock.filter(p =>
    p.quantity > 0 && p.quantity <= p.lowStockLimit
  );

  const out = db.stock.filter(p => p.quantity <= 0);

  const today = localDateKey();

  const expiring = db.stock.filter(p => {
    if (!p.expiry) return false;
    return p.expiry <= today || p.expiry <=
      new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  });

  document.getElementById("smartLowStock").textContent = low.length;
  document.getElementById("smartExpiryCount").textContent = expiring.length;
  document.getElementById("outOfStockCount").textContent = out.length;

  document.getElementById("lowStockTableBody").innerHTML =
    low.length
      ? low.map(p => `
        <tr>
          <td>${escapeHTML(p.name)}</td>
          <td>${p.quantity}</td>
          <td>Consider restocking</td>
        </tr>
      `).join("")
      : `<tr><td colspan="3">No low-stock alerts.</td></tr>`;

  document.getElementById("expiryTableBody").innerHTML =
    expiring.length
      ? expiring.map(p => `
        <tr>
          <td>${escapeHTML(p.name)}</td>
          <td>${p.quantity}</td>
          <td>${escapeHTML(p.expiry)}</td>
          <td>${p.expiry < today ? "Expired" : "Expiring soon"}</td>
        </tr>
      `).join("")
      : `<tr><td colspan="4">No expiry alerts.</td></tr>`;

  const predictions = db.stock.map(p => {
    const recentSales = db.sales.filter(s =>
      s.productId === p.id &&
      s.timestamp >= Date.now() - 7 * 86400000
    );

    const sold = recentSales.reduce((sum, s) => sum + s.quantity, 0);
    const average = sold / 7;
    const daysLeft = average > 0 ? Math.floor(p.quantity / average) : null;

    let prediction = "No recent sales data";
    if (average > 0 && daysLeft <= 7) prediction = "Restock soon";
    else if (average > 0) prediction = `Estimated ${daysLeft} days of stock`;

    return `
      <tr>
        <td>${escapeHTML(p.name)}</td>
        <td>${p.quantity}</td>
        <td>${sold}</td>
        <td>${prediction}</td>
      </tr>
    `;
  });

  document.getElementById("stockPredictionBody").innerHTML =
    predictions.length
      ? predictions.join("")
      : `<tr><td colspan="4">Not enough sales data yet.</td></tr>`;
}


/* ================= SUPPLIER TABLE ================= */

function renderSuppliers() {
  const rows = [...db.suppliers].sort((a, b) => b.timestamp - a.timestamp);

  document.getElementById("supplierTableBody").innerHTML =
    rows.length
      ? rows.map(s => `
        <tr>
          <td>${escapeHTML(s.supplier)}</td>
          <td>${escapeHTML(s.productName)}</td>
          <td>${s.quantity}</td>
          <td>${money(s.totalCost)}</td>
          <td>${formatDate(s.timestamp)} ${formatTime(s.timestamp)}</td>
        </tr>
      `).join("")
      : `<tr><td colspan="5">No supplier purchases recorded.</td></tr>`;
}


/* ================= CREDIT TABLE ================= */

function renderCredits() {
  const pending = db.credits.reduce((sum, c) => sum + c.amount, 0);
  const paid = db.paid.reduce((sum, c) => sum + c.amount, 0);

  document.getElementById("creditPendingAmount").textContent = money(pending);
  document.getElementById("creditPaidAmount").textContent = money(paid);

  document.getElementById("creditTableBody").innerHTML =
    db.credits.length
      ? db.credits.map(c => `
        <tr>
          <td>${escapeHTML(c.customer)}</td>
          <td>${escapeHTML(c.mobile)}</td>
          <td>${escapeHTML(c.productName)}</td>
          <td>${c.quantity}</td>
          <td>${money(c.amount)}</td>
          <td>${formatDate(c.timestamp)} ${formatTime(c.timestamp)}</td>
          <td>
            <button class="primary-btn"
              onclick="markCreditPaid('${c.id}')">
              Mark Paid
            </button>
          </td>
        </tr>
      `).join("")
      : `<tr><td colspan="7">No pending credits.</td></tr>`;

  document.getElementById("paidCreditTableBody").innerHTML =
    db.paid.length
      ? [...db.paid].sort((a, b) => b.paidAt - a.paidAt).map(c => `
        <tr>
          <td>${escapeHTML(c.customer)}</td>
          <td>${escapeHTML(c.productName)}</td>
          <td>${money(c.amount)}</td>
          <td>${formatDate(c.paidAt)}</td>
        </tr>
      `).join("")
      : `<tr><td colspan="4">No paid records.</td></tr>`;
}


/* ================= REPORTS ================= */

function groupSales(sales) {
  const groups = {};

  sales.forEach(s => {
    if (!groups[s.productId]) {
      groups[s.productId] = {
        name: s.productName,
        quantity: 0,
        revenue: 0
      };
    }

    groups[s.productId].quantity += s.quantity;
    groups[s.productId].revenue += s.amount;
  });

  return Object.values(groups).sort((a, b) => b.revenue - a.revenue);
}

function getFilteredSales() {
  const type = document.getElementById("reportType").value;
  const date = document.getElementById("reportDate").value;
  const month = document.getElementById("reportMonth").value;
  const year = document.getElementById("reportYear").value;

  return db.sales.filter(s => {
    const d = new Date(s.timestamp);

    if (type === "daily") return dateKey(s.timestamp) === (date || localDateKey());
    if (type === "monthly") return monthOf(s.timestamp) === (month || monthKey());
    if (type === "yearly") return d.getFullYear() === Number(year || d.getFullYear());
    return true;
  });
}

function renderReport() {
  const type = document.getElementById("reportType").value;

  document.getElementById("dailyFilter").classList.toggle("hidden", type !== "daily");
  document.getElementById("monthlyFilter").classList.toggle("hidden", type !== "monthly");
  document.getElementById("yearlyFilter").classList.toggle("hidden", type !== "yearly");

  const sales = getFilteredSales();
  const groups = groupSales(sales);

  const revenue = sales.reduce((sum, s) => sum + s.amount, 0);
  const quantity = sales.reduce((sum, s) => sum + s.quantity, 0);

  document.getElementById("reportRevenue").textContent = money(revenue);
  document.getElementById("reportTransactions").textContent = sales.length;
  document.getElementById("reportQuantity").textContent = quantity;

  document.getElementById("reportTableBody").innerHTML =
    groups.length
      ? groups.map(g => `
        <tr>
          <td>${escapeHTML(g.name)}</td>
          <td>${g.quantity}</td>
          <td>${money(g.revenue)}</td>
        </tr>
      `).join("")
      : `<tr><td colspan="3">No sales found for this period.</td></tr>`;

  document.getElementById("topProductsList").innerHTML =
    groups.length
      ? groups.slice(0, 5).map((g, index) => `
        <p style="padding:10px 0;border-bottom:1px solid #eee">
          ${index + 1}. <strong>${escapeHTML(g.name)}</strong>
          — ${g.quantity} sold — ${money(g.revenue)}
        </p>
      `).join("")
      : "No sales data available yet.";

  renderSalesChart(groups);
}

function renderSalesChart(groups) {
  const canvas = document.getElementById("salesChart");
  if (!canvas || typeof Chart === "undefined") return;

  if (salesChart) salesChart.destroy();

  salesChart = new Chart(canvas, {
    type: "bar",
    data: {
      labels: groups.map(g => g.name),
      datasets: [{
        label: "Sales Revenue",
        data: groups.map(g => g.revenue),
        backgroundColor: "#789477",
        borderRadius: 7
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        y: {
          beginAtZero: true
        }
      }
    }
  });
}

document.getElementById("reportType").addEventListener("change", renderReport);
document.getElementById("generateReportBtn").addEventListener("click", renderReport);

document.getElementById("reportDate").value = localDateKey();
document.getElementById("reportMonth").value = monthKey();
document.getElementById("reportYear").value = new Date().getFullYear();

document.getElementById("exportReportBtn").addEventListener("click", () => {
  const sales = getFilteredSales();

  if (!sales.length) {
    alert("No records to export.");
    return;
  }

  const rows = [
    ["Product", "Quantity", "Unit Price", "Total Amount", "Date", "Time"],
    ...sales.map(s => [
      s.productName,
      s.quantity,
      s.unitPrice,
      s.amount,
      formatDate(s.timestamp),
      formatTime(s.timestamp)
    ])
  ];

  const csv = rows.map(row =>
    row.map(value =>
      `"${String(value).replace(/"/g, '""')}"`
    ).join(",")
  ).join("\n");

  const blob = new Blob(["\uFEFF" + csv], {
    type: "text/csv;charset=utf-8;"
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "GreenGrocer-Report.csv";
  link.click();

  URL.revokeObjectURL(url);
});


/* ================= VOICE INPUT ================= */

/*
  Microphone buttons are added beside the form fields.
  Speech recognition requires a supported browser and
  microphone permission. Chrome on HTTPS is recommended.
*/

const SpeechRecognition =
  window.SpeechRecognition || window.webkitSpeechRecognition;

function addVoiceButton(inputId, label) {
  const input = document.getElementById(inputId);
  if (!input || input.dataset.voiceAdded) return;

  input.dataset.voiceAdded = "true";

  const wrapper = document.createElement("div");
  wrapper.style.display = "flex";
  wrapper.style.alignItems = "center";
  wrapper.style.gap = "7px";

  input.parentNode.insertBefore(wrapper, input);
  wrapper.appendChild(input);

  const button = document.createElement("button");
  button.type = "button";
  button.innerHTML = "🎙";
  button.title = `Speak ${label}`;
  button.setAttribute("aria-label", `Speak ${label}`);

  button.style.cssText = `
    flex: 0 0 45px;
    height: 43px;
    margin-top: -10px;
    margin-bottom: 7px;
    border-radius: 9px;
    background: #f4dfe3;
    color: #76545d;
    font-size: 19px;
  `;

  wrapper.appendChild(button);

  button.addEventListener("click", () => startFieldVoice(input, button, label));
}

function startFieldVoice(input, button, label) {
  if (!SpeechRecognition) {
    alert("Voice input is not supported in this browser. Please use Chrome.");
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = "en-IN";
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;

  button.innerHTML = "🔴";
  button.disabled = true;

  recognition.onresult = event => {
    const spoken = event.results[0][0].transcript.trim();

    if (input.tagName === "SELECT") {
      const match = [...input.options].find(option =>
        option.text.toLowerCase().trim() === spoken.toLowerCase()
      );

      if (match) {
        input.value = match.value;
      } else {
        alert(`I heard "${spoken}", but could not find that product. Please select it from the list.`);
      }
    } else {
      const isNumeric = input.type === "number" || input.type === "tel";
      const cleaned = isNumeric
        ? spoken.replace(/[^\d.]/g, "")
        : spoken;

      input.value = cleaned;
    }

    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };

  recognition.onerror = event => {
    console.error("Voice error:", event.error);
    alert("Could not recognise your voice. Please try again.");
  };

  recognition.onend = () => {
    button.innerHTML = "🎙";
    button.disabled = false;
  };

  recognition.start();
}

/* Sales */
addVoiceButton("saleProduct", "product");
addVoiceButton("saleQuantity", "quantity");

/* Stock */
addVoiceButton("stockProductName", "product name");
addVoiceButton("stockQuantity", "quantity");
addVoiceButton("stockPurchasePrice", "purchase price");
addVoiceButton("stockSellingPrice", "selling price");

/* Supplier */
addVoiceButton("supplierName", "supplier name");
addVoiceButton("supplierProduct", "product");
addVoiceButton("supplierQuantity", "quantity");
addVoiceButton("supplierUnitPrice", "purchase price");

/* Credit */
addVoiceButton("creditCustomer", "customer name");
addVoiceButton("creditMobile", "mobile number");
addVoiceButton("creditProduct", "product");
addVoiceButton("creditQuantity", "quantity");


/* ================= VOICE ASSISTANT ================= */

let mainRecognition = null;

function openVoiceAssistant() {
  openModal("voiceModal");
}

document.getElementById("dashboardVoiceBtn").onclick = openVoiceAssistant;
document.getElementById("openVoiceAssistant").onclick = openVoiceAssistant;

document.getElementById("startVoiceBtn").addEventListener("click", () => {
  if (!SpeechRecognition) {
    alert("Please use Chrome for voice recognition.");
    return;
  }

  if (mainRecognition) {
    try { mainRecognition.stop(); } catch (e) {}
  }

  mainRecognition = new SpeechRecognition();
  mainRecognition.lang = "en-IN";
  mainRecognition.interimResults = false;

  document.getElementById("voiceStatus").textContent = "Listening...";

  mainRecognition.onresult = event => {
    const spoken = event.results[0][0].transcript;

    document.getElementById("voiceTranscript").textContent = spoken;
    document.getElementById("voiceStatus").textContent = "Voice received";

    if (typeof window.shopAIReply === "function") {
      window.shopAIReply(spoken);
    } else {
      document.getElementById("voiceResponse").textContent =
        "Your request was received. You can also ask questions in the ShopAI chat.";
    }
  };

  mainRecognition.onerror = () => {
    document.getElementById("voiceStatus").textContent =
      "Voice recognition error. Try again.";
  };

  mainRecognition.onend = () => {
    document.getElementById("voiceStatus").textContent = "Ready to listen";
  };

  mainRecognition.start();
});

document.getElementById("stopVoiceBtn").addEventListener("click", () => {
  if (mainRecognition) mainRecognition.stop();
});


/* ================= SHOPAI PANEL ================= */

document.getElementById("shopAIFloatingBtn").onclick = () => {
  document.getElementById("shopAIPanel").classList.toggle("hidden");
};

document.getElementById("closeShopAI").onclick = () => {
  document.getElementById("shopAIPanel").classList.add("hidden");
};

document.querySelectorAll(".shopai-suggestions button").forEach(button => {
  button.addEventListener("click", () => {
    const input = document.getElementById("shopAIInput");
    input.value = button.dataset.question;
    document.getElementById("shopAIForm").requestSubmit();
  });
});


/* ================= REFRESH ALL ================= */

function refreshEverything() {
  renderDashboard();
  renderSales();
  renderStock();
  renderSmartStock();
  renderSuppliers();
  renderCredits();
  refreshProductOptions();

  const reportType = document.getElementById("reportType");
  if (reportType) renderReport();

  updateSaleCalculation();
  updateCreditCalculation();
  updateSupplierCalculation();
}

/* Keep these functions available to shopai.js */
window.db = db;
window.money = money;
window.createId = createId;
window.localDateKey = localDateKey;
window.dateKey = dateKey;
window.monthOf = monthOf;
window.monthKey = monthKey;
window.groupSales = groupSales;
window.refreshEverything = refreshEverything;


/* ================= AUTOMATIC DATE REFRESH ================= */

setInterval(() => {
  document.getElementById("currentDate").textContent =
    new Date().toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });

  renderDashboard();
}, 60000);


/* ================= START APPLICATION ================= */

(function initialise() {
  const account = localStorage.getItem(ACCOUNT_KEY);

  if (account) {
    openApplication();
    showAuthForm("loginForm");
  } else {
    authScreen.classList.remove("hidden");
    appScreen.classList.add("hidden");
    showAuthForm("registerForm");
  }
})();
