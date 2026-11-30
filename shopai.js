
/* =========================================
   GREENGROCER - SHOPAI ASSISTANT
   Text Commands | Voice Commands | Shop Insights
========================================= */

"use strict";

let shopAIRecognition = null;
let shopAIPendingAction = null;
let shopAIListening = false;


/* =========================================
   1. CHAT INTERFACE
========================================= */

const shopAIInput = document.getElementById("shopaiInput");
const shopAISend = document.getElementById("shopaiSend");
const shopAIMic = document.getElementById("shopaiMic");
const shopAIMessages = document.getElementById("shopaiMessages");

function shopAIAddMessage(message, sender = "ai") {
  const div = document.createElement("div");

  div.className = sender === "user" ? "user-message" : "ai-message";
  div.textContent = message;

  shopAIMessages.appendChild(div);
  shopAIMessages.scrollTop = shopAIMessages.scrollHeight;
}

function shopAIReply(message) {
  shopAIAddMessage(message, "ai");
}

function shopAIGetInput() {
  const message = shopAIInput.value.trim();

  if (!message) return;

  shopAIAddMessage(message, "user");
  shopAIInput.value = "";

  shopAIProcess(message);
}

shopAISend.addEventListener("click", shopAIGetInput);

shopAIInput.addEventListener("keydown", event => {
  if (event.key === "Enter") {
    shopAIGetInput();
  }
});


/* =========================================
   2. SUGGESTED QUESTIONS
========================================= */

document.querySelectorAll(".ai-suggestion").forEach(button => {
  button.addEventListener("click", () => {
    const message = button.textContent.trim();

    shopAIAddMessage(message, "user");
    shopAIProcess(message);
  });
});


/* =========================================
   3. COMMON HELPERS
========================================= */

function aiMoney(value) {
  return "₹" + Number(value || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function aiToday() {
  return localDateKey();
}

function aiTodaySales() {
  return db.sales.filter(sale => dateKey(sale.date) === aiToday());
}

function aiMonthSales(month = monthKey()) {
  return db.sales.filter(sale => monthOf(sale.date) === month);
}

function aiProductByName(name) {
  const normalized = name.trim().toLowerCase();

  return db.stock.find(product =>
    product.name.trim().toLowerCase() === normalized
  );
}

function aiFormatList(items) {
  return items.map(item => `• ${item}`).join("\n");
}

function aiExtractQuantity(text) {
  const match = text.match(/\b(\d+(?:\.\d+)?)\b/);
  return match ? Number(match[1]) : null;
}

function aiCleanProductName(name) {
  return name
    .replace(/\b(kgs?|kilograms?|grams?|gms?|packets?|packet|pieces?|pcs?|litres?|liters?|litres?|l|boxes?|box|bottles?|bottle|units?)\b/gi, " ")
    .replace(/\b(of|the|product|please|for|rupees?|rs\.?)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}


/* =========================================
   4. TRANSACTION CONFIRMATION
========================================= */

function aiAskConfirmation(description, action) {
  shopAIPendingAction = action;

  shopAIReply(
    description +
    "\n\nShould I save this transaction? Reply YES to confirm or NO to cancel."
  );
}

function aiCancelPending() {
  shopAIPendingAction = null;
  shopAIReply("Transaction cancelled. No records or stock were changed.");
}

function aiConfirmPending() {
  if (!shopAIPendingAction) {
    shopAIReply("There is no transaction waiting for confirmation.");
    return;
  }

  const action = shopAIPendingAction;
  shopAIPendingAction = null;

  try {
    action();
  } catch (error) {
    console.error(error);
    shopAIReply("I couldn't save that transaction. Please try again.");
  }
}


/* =========================================
   5. RECORD CASH SALE
   Example:
   record 5 kg rice sold for 300 rupees
========================================= */

function aiPrepareSale(message) {
  const match = message.match(
    /(?:record|add|sell|sold)\s+(\d+(?:\.\d+)?)\s*(.*?)\s+(?:sold\s+)?(?:for|at)\s*(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?)?/i
  );

  if (!match) return false;

  const qty = Number(match[1]);
  const rawProduct = match[2]
    .replace(/\bsold\b/gi, "")
    .trim();

  const productName = aiCleanProductName(rawProduct);
  const amount = Number(match[3]);

  if (!productName || qty <= 0 || amount <= 0) {
    shopAIReply("Please provide a valid product, quantity and sale amount.");
    return true;
  }

  const product = aiProductByName(productName);

  if (!product) {
    shopAIReply(
      `I couldn't find the exact product "${productName}" in your stock. Please check the product name or add it to stock first.`
    );
    return true;
  }

  if (qty > product.qty) {
    shopAIReply(
      `Only ${product.qty} units of ${product.name} are available. I cannot record this sale.`
    );
    return true;
  }

  aiAskConfirmation(
    `Sale details:\nProduct: ${product.name}\nQuantity: ${qty}\nAmount: ${aiMoney(amount)}`,
    () => {
      const currentProduct = db.stock.find(item => item.id === product.id);

      if (!currentProduct || currentProduct.qty < qty) {
        shopAIReply("Stock changed before confirmation. The sale was not saved.");
        return;
      }

      db.sales.push({
        id: createId(),
        productId: currentProduct.id,
        product: currentProduct.name,
        qty,
        amount,
        buy: currentProduct.buy,
        sell: currentProduct.sell,
        date: Date.now(),
        type: "cash"
      });

      currentProduct.qty -= qty;

      saveDatabase();
      refreshEverything();

      shopAIReply(
        `Sale successfully recorded!\n${qty} units of ${currentProduct.name} sold for ${aiMoney(amount)}. Stock has been updated.`
      );
    }
  );

  return true;
}


/* =========================================
   6. ADD EXISTING PRODUCT TO STOCK
   Example:
   add 20 packets of sugar to stock
========================================= */

function aiPrepareStockAddition(message) {
  const match = message.match(
    /(?:add|increase)\s+(\d+(?:\.\d+)?)\s*(.*?)\s+(?:to\s+)?(?:the\s+)?stock/i
  );

  if (!match) return false;

  const qty = Number(match[1]);
  const productName = aiCleanProductName(match[2]);

  if (!productName || qty <= 0) {
    shopAIReply("Please provide a valid product name and quantity.");
    return true;
  }

  const product = aiProductByName(productName);

  if (!product) {
    shopAIReply(
      `I couldn't find ${productName} in your inventory. Please use Stock → Add Details to register a new product with its purchase and selling prices.`
    );
    return true;
  }

  aiAskConfirmation(
    `Stock addition:\nProduct: ${product.name}\nQuantity to add: ${qty}\nCurrent stock: ${product.qty}\nNew stock: ${product.qty + qty}`,
    () => {
      const currentProduct = db.stock.find(item => item.id === product.id);

      if (!currentProduct) {
        shopAIReply("Product no longer exists. Nothing was saved.");
        return;
      }

      currentProduct.qty += qty;

      saveDatabase();
      refreshEverything();

      shopAIReply(
        `${qty} units of ${currentProduct.name} added successfully. Available stock is now ${currentProduct.qty}.`
      );
    }
  );

  return true;
}


/* =========================================
   7. RECORD CREDIT TRANSACTION
   Example:
   Ravi took 2 packets of rice on credit for 100
========================================= */

function aiPrepareCredit(message) {
  const match = message.match(
    /^(.+?)\s+took\s+(\d+(?:\.\d+)?)\s+(.+?)\s+on\s+credit\s+for\s+(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?)?$/i
  );

  if (!match) return false;

  const customer = match[1].trim();
  const qty = Number(match[2]);
  const productName = aiCleanProductName(match[3]);
  const amount = Number(match[4]);

  if (!customer || qty <= 0 || amount <= 0) {
    shopAIReply("Please provide valid credit details.");
    return true;
  }

  const product = aiProductByName(productName);

  if (!product) {
    shopAIReply(
      `I couldn't find the exact product "${productName}" in your stock.`
    );
    return true;
  }

  if (qty > product.qty) {
    shopAIReply(
      `Only ${product.qty} units of ${product.name} are available. Credit was not recorded.`
    );
    return true;
  }

  shopAIReply(
    `I found the product and quantity, but I also need ${customer}'s mobile number to save a credit entry. Please use Credit / Udhaar → Add Details to complete this transaction. No stock has been changed.`
  );

  return true;
}


/* =========================================
   8. SUPPLIER PURCHASE
   Example:
   supplier Ramesh supplied 50 kg rice for 2000
========================================= */

function aiPrepareSupplier(message) {
  const match = message.match(
    /^supplier\s+(.+?)\s+supplied\s+(\d+(?:\.\d+)?)\s+(.+?)\s+for\s+(?:₹|rs\.?\s*)?(\d+(?:\.\d+)?)\s*(?:rupees?|rs\.?)?$/i
  );

  if (!match) return false;

  const supplierName = match[1].trim();
  const qty = Number(match[2]);
  const productName = aiCleanProductName(match[3]);
  const cost = Number(match[4]);

  if (!supplierName || !productName || qty <= 0 || cost <= 0) {
    shopAIReply("Please provide a valid supplier, product, quantity and total cost.");
    return true;
  }

  const product = aiProductByName(productName);

  if (!product) {
    shopAIReply(
      `The product "${productName}" is not in stock. Please use Stock → Add Details to set its purchase and selling prices before recording this supplier purchase.`
    );
    return true;
  }

  aiAskConfirmation(
    `Supplier purchase:\nSupplier: ${supplierName}\nProduct: ${product.name}\nQuantity: ${qty}\nTotal purchase cost: ${aiMoney(cost)}`,
    () => {
      const currentProduct = db.stock.find(item => item.id === product.id);

      if (!currentProduct) {
        shopAIReply("Product no longer exists. Purchase was not saved.");
        return;
      }

      const oldQty = Number(currentProduct.qty);
      const oldBuy = Number(currentProduct.buy);

      currentProduct.qty = oldQty + qty;
      currentProduct.buy =
        ((oldQty * oldBuy) + cost) / (oldQty + qty);

      db.suppliers.push({
        id: createId(),
        supplier: supplierName,
        product: currentProduct.name,
        productId: currentProduct.id,
        qty,
        cost,
        date: Date.now()
      });

      saveDatabase();
      refreshEverything();

      shopAIReply(
        `Purchase recorded!\n${supplierName} supplied ${qty} units of ${currentProduct.name}. Stock has increased.`
      );
    }
  );

  return true;
}


/* =========================================
   9. SALES QUESTIONS
========================================= */

function aiAnswerTodaySales() {
  const sales = aiTodaySales();

  if (sales.length === 0) {
    shopAIReply("No sales have been recorded today yet.");
    return;
  }

  const revenue = sales.reduce(
    (sum, sale) => sum + Number(sale.amount), 0
  );

  const qty = sales.reduce(
    (sum, sale) => sum + Number(sale.qty), 0
  );

  shopAIReply(
    `Today's business summary:\nRevenue: ${aiMoney(revenue)}\nTransactions: ${sales.length}\nTotal quantity sold: ${qty}`
  );
}

function aiAnswerMonthSales(month) {
  const sales = aiMonthSales(month);

  if (sales.length === 0) {
    shopAIReply(`No sales have been recorded for ${month}.`);
    return;
  }

  const revenue = sales.reduce(
    (sum, sale) => sum + Number(sale.amount), 0
  );

  const groups = groupSales(sales);

  shopAIReply(
    `Sales report for ${month}\nTotal revenue: ${aiMoney(revenue)}\nTransactions: ${sales.length}\n\nProduct-wise sales:\n` +
    groups.map(item =>
      `${item.product}: ${item.qty} units — ${aiMoney(item.amount)}`
    ).join("\n")
  );
}


/* =========================================
   10. STOCK QUESTIONS
========================================= */

function aiAnswerStock() {
  if (db.stock.length === 0) {
    shopAIReply("Your inventory is empty. Add products in the Stock section.");
    return;
  }

  const items = db.stock.map(product =>
    `${product.name}: ${number(product.qty)} units`
  );

  shopAIReply(
    `Your current inventory contains ${db.stock.length} products:\n\n${items.join("\n")}`
  );
}

function aiAnswerLowStock() {
  const low = db.stock.filter(product => product.qty <= 5);

  if (low.length === 0) {
    shopAIReply("Great! No products are currently at or below the low-stock threshold of 5 units.");
    return;
  }

  shopAIReply(
    `Low-stock products:\n${low.map(product =>
      `${product.name}: ${number(product.qty)} units remaining`
    ).join("\n")}`
  );
}

function aiAnswerExpiry() {
  const today = localDateKey();

  const expiring = db.stock.filter(product =>
    product.expiry && product.expiry <= today
  );

  if (expiring.length === 0) {
    shopAIReply("No expired products or products expiring today were found.");
    return;
  }

  shopAIReply(
    `Products that have expired or expire today:\n${expiring.map(product =>
      `${product.name}: ${product.expiry}`
    ).join("\n")}`
  );
}

function aiAnswerTopProducts() {
  const groups = groupSales(aiTodaySales());

  if (groups.length === 0) {
    shopAIReply("No sales recorded today. I need sales data to identify today's top-selling products.");
    return;
  }

  shopAIReply(
    `Today's top-selling products:\n${groups.slice(0, 5).map((item, index) =>
      `${index + 1}. ${item.product}: ${item.qty} units`
    ).join("\n")}`
  );
}


/* =========================================
   11. CREDIT QUESTIONS
========================================= */

function aiAnswerPendingCredit() {
  if (db.credits.length === 0) {
    shopAIReply("There are no pending customer credits.");
    return;
  }

  shopAIReply(
    `Pending customer credits:\nTotal outstanding: ${aiMoney(
      db.credits.reduce((sum, item) => sum + Number(item.amount), 0)
    )}\n\n${db.credits.map(item =>
      `${item.customer} — ${item.product} — ${aiMoney(item.amount)}`
    ).join("\n")}`
  );
}


/* =========================================
   12. PROCESS USER COMMAND
========================================= */

function shopAIProcess(rawMessage) {
  const message = rawMessage.trim();
  const lower = message.toLowerCase();

  if (!message) return;

  /* Confirmation and cancellation */

  if (/^(yes|confirm|confirm it|save|save it|okay|ok)$/i.test(lower)) {
    aiConfirmPending();
    return;
  }

  if (/^(no|cancel|cancel it|don't save|do not save)$/i.test(lower)) {
    if (shopAIPendingAction) {
      aiCancelPending();
    } else {
      shopAIReply("There is no pending transaction to cancel.");
    }
    return;
  }

  if (shopAIPendingAction) {
    shopAIReply("Please reply YES to confirm the pending transaction or NO to cancel it first.");
    return;
  }

  /* Transaction commands */

  if (aiPrepareSale(message)) return;
  if (aiPrepareStockAddition(message)) return;
  if (aiPrepareCredit(message)) return;
  if (aiPrepareSupplier(message)) return;

  /* Questions */

  if (
    /how much.*(earn|earned|revenue|sales)|today'?s earnings|today'?s revenue|today sales/i.test(lower)
  ) {
    aiAnswerTodaySales();
    return;
  }

  if (
    /march sales|april sales|may sales|june sales|july sales|august sales|september sales|october sales|november sales|december sales|january sales|february sales/i.test(lower)
  ) {
    const months = {
      january: "01", february: "02", march: "03",
      april: "04", may: "05", june: "06",
      july: "07", august: "08", september: "09",
      october: "10", november: "11", december: "12"
    };

    const monthName = lower.match(
      /january|february|march|april|may|june|july|august|september|october|november|december/
    )[0];

    const yearMatch = lower.match(/\b20\d{2}\b/);
    const year = yearMatch ? yearMatch[0] : String(new Date().getFullYear());

    aiAnswerMonthSales(`${year}-${months[monthName]}`);
    return;
  }

  if (
    /show.*(stock|inventory)|list.*products|what.*(in stock|products)/i.test(lower)
  ) {
    aiAnswerStock();
    return;
  }

  if (
    /low stock|products.*running low|which products.*low/i.test(lower)
  ) {
    aiAnswerLowStock();
    return;
  }

  if (
    /expir|expiry|expired products/i.test(lower)
  ) {
    aiAnswerExpiry();
    return;
  }

  if (
    /top selling|best selling|most sold|top products/i.test(lower)
  ) {
    aiAnswerTopProducts();
    return;
  }

  if (
    /pending credit|udhaar|who.*owe|customer.*credit/i.test(lower)
  ) {
    aiAnswerPendingCredit();
    return;
  }

  if (
    /total products|number of products/i.test(lower)
  ) {
    shopAIReply(`You currently have ${db.stock.length} different products in your inventory.`);
    return;
  }

  if (
    /hello|hi|hey|good morning|good evening/i.test(lower)
  ) {
    shopAIReply("Hello! I'm ShopAI. I can help you record sales, update stock, track credit and understand your shop reports. What would you like to do?");
    return;
  }

  if (
    /help|what can you do|commands/i.test(lower)
  ) {
    shopAIReply(
      "Here are some commands you can try:\n\n" +
      "• How much did I earn today?\n" +
      "• Show my March sales\n" +
      "• Show my stock\n" +
      "• Low stock products\n" +
      "• Who has pending credit?\n" +
      "• Which products are going to expire?\n" +
      "• Top selling products\n\n" +
      "To record a transaction:\n" +
      "• Record 5 kg rice sold for 300 rupees\n" +
      "• Add 20 packets of sugar to stock\n" +
      "• Ravi took 2 packets of rice on credit for 100\n" +
      "• Supplier Ramesh supplied 50 kg rice for 2000\n\n" +
      "Transaction commands may require additional details to be entered in their forms."
    );
    return;
  }

  shopAIReply(
    "I couldn't understand that request. Try asking about sales, stock, credit or reports. Type HELP to see example commands."
  );
}


/* =========================================
   13. VOICE RECOGNITION
========================================= */

function startShopAIVoice() {
  const SpeechRecognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  if (!SpeechRecognition) {
    shopAIReply(
      "Voice recognition is not supported by this browser. Please open GreenGrocer in Google Chrome and try again."
    );
    return;
  }

  if (shopAIListening) {
    shopAIRecognition?.stop();
    return;
  }

  shopAIRecognition = new SpeechRecognition();

  shopAIRecognition.lang = "en-IN";
  shopAIRecognition.continuous = false;
  shopAIRecognition.interimResults = false;
  shopAIRecognition.maxAlternatives = 1;

  shopAIRecognition.onstart = () => {
    shopAIListening = true;
    shopAIMic.textContent = "⏹";
    shopAIMic.title = "Stop voice input";
    shopAIReply("I'm listening. Speak your command in English.");
  };

  shopAIRecognition.onresult = event => {
    const transcript = event.results[0][0].transcript.trim();

    if (!transcript) {
      shopAIReply("I didn't catch that. Please try again.");
      return;
    }

    shopAIAddMessage(transcript, "user");
    shopAIProcess(transcript);
  };

  shopAIRecognition.onerror = event => {
    console.error("Speech recognition error:", event.error);

    if (event.error === "not-allowed") {
      shopAIReply("Microphone permission was denied. Please allow microphone access in your browser settings.");
    } else if (event.error === "no-speech") {
      shopAIReply("I couldn't hear anything. Please try speaking again.");
    } else {
      shopAIReply("Voice recognition encountered an issue. You can still type your command.");
    }
  };

  shopAIRecognition.onend = () => {
    shopAIListening = false;
    shopAIMic.textContent = "🎙";
    shopAIMic.title = "Voice input";
  };

  try {
    shopAIRecognition.start();
  } catch (error) {
    shopAIListening = false;
    shopAIMic.textContent = "🎙";
    shopAIReply("Could not start voice recognition. Please try again.");
  }
}

shopAIMic.addEventListener("click", startShopAIVoice);


/* =========================================
   14. INITIAL MESSAGE
========================================= */

shopAIReply(
  "ShopAI is ready! Ask me about your sales, stock, customer credit or business reports. You can type or use the microphone."
);
