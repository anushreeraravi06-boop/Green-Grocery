
/* =====================================================
   GREENGROCER - SHOPAI
   Text Assistant | Voice Assistant | Shop Commands
===================================================== */

(() => {
  "use strict";

  const chat = document.getElementById("shopAIChat");
  const form = document.getElementById("shopAIForm");
  const input = document.getElementById("shopAIInput");
  const voiceButton = document.getElementById("shopAIVoiceBtn");

  if (!chat || !form || !input) return;

  let pendingAction = null;
  let commandRecognition = null;

  function addMessage(message, type = "ai") {
    const div = document.createElement("div");
    div.className = type === "user" ? "user-message" : "ai-message";
    div.textContent = message;
    chat.appendChild(div);
    chat.scrollTop = chat.scrollHeight;
  }

  function cleanName(value) {
    return value
      .toLowerCase()
      .replace(/\b(kg|kgs|kilograms?|grams?|g|litres?|liters?|ml|packets?|packet|pieces?|piece|units?|unit|of|the|a|an)\b/gi, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function findProduct(name) {
    const search = cleanName(name);

    return db.stock.find(product =>
      product.name.toLowerCase() === search
    );
  }

  function askConfirmation(message, action) {
    pendingAction = action;
    addMessage(message + " Reply YES to confirm or NO to cancel.");
  }

  function answer(text) {
    const q = text.toLowerCase().trim();

    if (pendingAction) {
      if (/^(yes|confirm|okay|ok)$/i.test(q)) {
        const action = pendingAction;
        pendingAction = null;
        action();
        return;
      }

      if (/^(no|cancel|stop)$/i.test(q)) {
        pendingAction = null;
        addMessage("Okay, I cancelled that action.");
        return;
      }

      addMessage("Please reply YES to confirm or NO to cancel.");
      return;
    }

    // Today's earnings
    if (
      q.includes("today") &&
      (q.includes("earning") || q.includes("sales") || q.includes("revenue"))
    ) {
      const today = localDateKey();

      const sales = db.sales.filter(s => dateKey(s.timestamp) === today);
      const total = sales.reduce((sum, s) => sum + s.amount, 0);

      addMessage(
        `Today's earnings are ${money(total)} from ${sales.length} transactions.`
      );
      return;
    }

    // Monthly earnings
    if (
      q.includes("month") &&
      (q.includes("earning") || q.includes("sales") || q.includes("revenue"))
    ) {
      const month = monthKey();

      const sales = db.sales.filter(s => monthOf(s.timestamp) === month);
      const total = sales.reduce((sum, s) => sum + s.amount, 0);

      addMessage(
        `This month's sales are ${money(total)} from ${sales.length} transactions.`
      );
      return;
    }

    // Stock query
    if (q.includes("stock") || q.includes("inventory")) {
      if (q.includes("low")) {
        const low = db.stock.filter(p =>
          p.quantity > 0 && p.quantity <= p.lowStockLimit
        );

        addMessage(
          low.length
            ? "Low stock: " + low.map(p => `${p.name} (${p.quantity})`).join(", ")
            : "You have no low-stock products."
        );
        return;
      }

      if (q.includes("expiry") || q.includes("expire")) {
        const today = localDateKey();
        const products = db.stock.filter(p => p.expiry && p.expiry <=
          new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
        );

        addMessage(
          products.length
            ? products.map(p => `${p.name}: expiry ${p.expiry}`).join(". ")
            : "No products are expiring within the next 30 days."
        );
        return;
      }

      addMessage(
        db.stock.length
          ? "Current stock: " + db.stock.map(p => `${p.name}: ${p.quantity}`).join(", ")
          : "No products have been added yet."
      );
      return;
    }

    // Top-selling products
    if (q.includes("top") || q.includes("best selling") || q.includes("popular")) {
      const groups = groupSales(db.sales).slice(0, 5);

      addMessage(
        groups.length
          ? "Top-selling products: " +
            groups.map((p, i) => `${i + 1}. ${p.name}, ${p.quantity} sold`).join(". ")
          : "No sales have been recorded yet."
      );
      return;
    }

    // Pending credit
    if (q.includes("credit") || q.includes("udhaar") || q.includes("pending payment")) {
      const total = db.credits.reduce((sum, c) => sum + c.amount, 0);

      addMessage(
        `Total pending customer credit is ${money(total)} across ${db.credits.length} records.`
      );
      return;
    }

    // Total product count
    if (q.includes("how many products") || q.includes("total products")) {
      addMessage(`You currently have ${db.stock.length} different products.`);
      return;
    }

    // Record sale command
    const saleMatch = text.match(
      /^record\s+([\d.]+)\s+(.+?)\s+sold\s+for\s+([\d.]+)(?:\s+rupees?)?$/i
    );

    if (saleMatch) {
      const quantity = Number(saleMatch[1]);
      const product = findProduct(saleMatch[2]);
      const amount = Number(saleMatch[3]);

      if (!product) {
        addMessage("I couldn't find that product. Please check the product name in Stock.");
        return;
      }

      if (quantity <= 0 || quantity > product.quantity) {
        addMessage(`Available stock for ${product.name} is ${product.quantity}.`);
        return;
      }

      const expected = quantity * product.sellingPrice;

      if (Math.abs(amount - expected) > 0.01) {
        addMessage(
          `The calculated selling amount is ${money(expected)}. Your product price is ${money(product.sellingPrice)} per unit.`
        );
        return;
      }

      askConfirmation(
        `Record ${quantity} units of ${product.name} for ${money(expected)}?`,
        () => {
          product.quantity -= quantity;

          db.sales.push({
            id: createId(),
            productId: product.id,
            productName: product.name,
            quantity,
            unitPrice: product.sellingPrice,
            amount: expected,
            costPrice: product.purchasePrice,
            timestamp: Date.now()
          });

          saveDatabase();
          refreshEverything();
          addMessage("Sale recorded successfully!");
        }
      );
      return;
    }

    // Add stock command for an existing product
    const stockMatch = text.match(
      /^add\s+([\d.]+)\s+(.+?)\s+to\s+stock$/i
    );

    if (stockMatch) {
      const quantity = Number(stockMatch[1]);
      const product = findProduct(stockMatch[2]);

      if (!product || quantity <= 0) {
        addMessage("Please check the product name and quantity.");
        return;
      }

      askConfirmation(
        `Add ${quantity} units of ${product.name} to stock?`,
        () => {
          product.quantity += quantity;
          saveDatabase();
          refreshEverything();
          addMessage("Stock updated successfully!");
        }
      );
      return;
    }

    // Supplier command
    const supplierMatch = text.match(
      /^supplier\s+(.+?)\s+supplied\s+([\d.]+)\s+(.+?)\s+for\s+([\d.]+)$/i
    );

    if (supplierMatch) {
      const supplier = supplierMatch[1].trim();
      const quantity = Number(supplierMatch[2]);
      const product = findProduct(supplierMatch[3]);
      const total = Number(supplierMatch[4]);

      if (!product || quantity <= 0 || total < 0) {
        addMessage("Please check the supplier, product and purchase details.");
        return;
      }

      const unitPrice = total / quantity;

      askConfirmation(
        `${supplier} supplied ${quantity} units of ${product.name} for ${money(total)}. Confirm?`,
        () => {
          const oldQuantity = product.quantity;
          const newQuantity = oldQuantity + quantity;

          product.purchasePrice =
            ((oldQuantity * product.purchasePrice) + (quantity * unitPrice)) /
            newQuantity;

          product.quantity = newQuantity;

          db.suppliers.push({
            id: createId(),
            supplier,
            productId: product.id,
            productName: product.name,
            quantity,
            unitPrice,
            totalCost: total,
            timestamp: Date.now()
          });

          saveDatabase();
          refreshEverything();
          addMessage("Supplier purchase saved and stock updated!");
        }
      );
      return;
    }

    addMessage(
      "I can help with today's earnings, monthly sales, stock, low-stock alerts, expiry, top products and pending credit. You can also ask me to record supported sales or stock updates."
    );
  }

  function handleMessage(text) {
    if (!text.trim()) return;

    addMessage(text, "user");
    answer(text);
  }

  form.addEventListener("submit", event => {
    event.preventDefault();

    const text = input.value.trim();
    if (!text) return;

    input.value = "";
    handleMessage(text);
  });

  // Voice command for ShopAI
  if (voiceButton) {
    voiceButton.addEventListener("click", () => {
      const SpeechRecognition =
        window.SpeechRecognition || window.webkitSpeechRecognition;

      if (!SpeechRecognition) {
        alert("Voice recognition is not supported. Please use Chrome.");
        return;
      }

      if (commandRecognition) {
        try { commandRecognition.stop(); } catch (e) {}
      }

      commandRecognition = new SpeechRecognition();
      commandRecognition.lang = "en-IN";
      commandRecognition.interimResults = false;

      voiceButton.textContent = "🔴 Listening...";

      commandRecognition.onresult = event => {
        const spoken = event.results[0][0].transcript;
        handleMessage(spoken);
      };

      commandRecognition.onerror = () => {
        addMessage("Sorry, I couldn't hear that. Please try again.");
      };

      commandRecognition.onend = () => {
        voiceButton.textContent = "🎙";
      };

      commandRecognition.start();
    });
  }

  // Allow the main Voice Assist window to use ShopAI
  window.shopAIReply = function (text) {
    const response = document.getElementById("voiceResponse");
    handleMessage(text);

    if (response) {
      response.textContent = "Your request was sent to ShopAI. Check the chat for its response.";
    }
  };

  // Initial welcome
  addMessage("Hello! I'm ShopAI. Ask me about your shop's sales, stock, credit or reports.");

})();
