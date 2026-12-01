async function updateModelStatus() {
  const status = document.querySelector("#model-status");
  if (!status) return;
  try {
    const response = await fetch("/api/status");
    const data = await response.json();
    status.textContent = data.available
      ? `Modelo local listo · ${data.model}`
      : data.message;
    status.classList.toggle("error", !data.available);
  } catch {
    status.textContent = "No se pudo consultar Ollama. Comprueba que esté iniciado.";
    status.classList.add("error");
  }
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("No se pudo abrir la imagen. Prueba con otro archivo."));
    };
    image.src = objectUrl;
  });
}

async function prepareLocalImage(file) {
  if (!file) throw new Error("Selecciona una fotografía antes de continuar.");
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("La foto original debe pesar menos de 20 MB.");
  }
  const image = await loadImage(file);
  const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  const compressed = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("No se pudo preparar la fotografía.")),
      "image/jpeg",
      0.78,
    );
  });
  if (compressed.size > 3 * 1024 * 1024) {
    throw new Error("La imagen procesada supera 3 MB. Elige una foto más pequeña.");
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("No se pudo leer la fotografía seleccionada."));
    reader.readAsDataURL(compressed);
  });
}

function setupAssistForm() {
  const form = document.querySelector("[data-assist-form]");
  if (!form) return;
  const button = form.querySelector('button[type="submit"]');
  const result = document.querySelector("#result");
  const resultText = document.querySelector("#result-text");
  const error = document.querySelector("#form-error");
  const imageInput = form.querySelector("[data-image-input]");
  const idleLabel = button.textContent;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    error.textContent = "";
    result.hidden = true;
    button.disabled = true;
    button.textContent = "Revisando lo que escribiste…";
    form.setAttribute("aria-busy", "true");

    try {
      const fields = Object.fromEntries(new FormData(form).entries());
      const payload = { project: form.dataset.project, fields };
      if (imageInput) payload.image = await prepareLocalImage(imageInput.files[0]);
      const response = await fetch("/api/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "No se pudo completar la solicitud.");
      resultText.textContent = data.answer;
      result.hidden = false;
      result.focus();
    } catch (requestError) {
      error.textContent = requestError.message || "Ocurrió un error inesperado.";
    } finally {
      button.disabled = false;
      button.textContent = idleLabel;
      form.removeAttribute("aria-busy");
    }
  });
}

function setupWalkabilityPreview() {
  const input = document.querySelector("#walk-image");
  const preview = document.querySelector("#walk-preview");
  const caption = document.querySelector("#walk-caption");
  if (!input || !preview || !caption) return;
  input.addEventListener("change", () => {
    const file = input.files[0];
    if (!file) {
      preview.removeAttribute("src");
      preview.hidden = true;
      caption.textContent = "Sin fotografía seleccionada · proporción 4:3";
      return;
    }
    if (preview.dataset.objectUrl) URL.revokeObjectURL(preview.dataset.objectUrl);
    const objectUrl = URL.createObjectURL(file);
    preview.src = objectUrl;
    preview.dataset.objectUrl = objectUrl;
    preview.hidden = false;
    caption.textContent = `Vista previa · ${file.name}`;
  });
}

function setupNoticeWordCount() {
  const textarea = document.querySelector("#notice_text");
  const count = document.querySelector("#notice-count");
  if (!textarea || !count) return;
  const render = () => {
    const words = textarea.value.trim().split(/\s+/u).filter(Boolean).length;
    count.textContent = `${new Intl.NumberFormat("es").format(words)} ${words === 1 ? "palabra" : "palabras"}`;
  };
  textarea.addEventListener("input", render);
  render();
}

function setupConsultationCount() {
  const textarea = document.querySelector("#responses");
  const output = document.querySelector("#response-count");
  if (!textarea || !output) return;
  const render = () => {
    const responses = textarea.value.split(/\r?\n/u).filter((line) => line.trim());
    output.textContent = `${responses.length} ${responses.length === 1 ? "aporte" : "aportes"}`;
  };
  textarea.addEventListener("input", render);
  render();
}

function setupSpeechRecognition() {
  const button = document.querySelector("#record-notes");
  const consent = document.querySelector("#speech-consent");
  const notes = document.querySelector("#voice-notes");
  const status = document.querySelector("#speech-status");
  if (!button || !consent || !notes || !status) return;
  let recognition = null;

  button.addEventListener("click", () => {
    if (!consent.checked) {
      status.textContent = "Lee y acepta primero la nota de privacidad para activar el dictado.";
      return;
    }
    if (button.dataset.active === "true") {
      recognition.stop();
      return;
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) {
      status.textContent = "Este navegador no ofrece dictado. Puedes escribir o pegar tus notas.";
      return;
    }
    recognition = new Recognition();
    recognition.lang = "es";
    recognition.continuous = true;
    recognition.interimResults = false;
    status.textContent = "Dictado activo. Selecciona «Detener dictado» para terminar.";
    button.textContent = "Detener dictado";
    button.setAttribute("aria-pressed", "true");
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .slice(event.resultIndex)
        .map((item) => item[0].transcript)
        .join(" ");
      notes.value = `${notes.value} ${transcript}`.trim();
    };
    recognition.onerror = () => {
      status.textContent = "No se pudo completar el dictado. Puedes escribir las notas.";
      button.textContent = "Iniciar dictado";
      button.setAttribute("aria-pressed", "false");
    };
    recognition.onend = () => {
      status.textContent = "Dictado terminado. Revisa la transcripción antes de enviarla.";
      button.textContent = "Iniciar dictado";
      button.setAttribute("aria-pressed", "false");
      button.dataset.active = "false";
    };
    button.dataset.active = "true";
    button.setAttribute("aria-pressed", "true");
    try {
      recognition.start();
    } catch {
      button.dataset.active = "false";
      button.setAttribute("aria-pressed", "false");
      button.textContent = "Iniciar dictado";
      status.textContent = "No se pudo iniciar el dictado. Puedes escribir las notas.";
    }
  });
}

function setupCommunityMap() {
  const form = document.querySelector("#community-form");
  if (!form) return;
  const areaInput = document.querySelector("#community-area");
  const noteInput = document.querySelector("#community-note");
  const reportInput = document.querySelector("#community-reports");
  const list = document.querySelector("#community-list");
  const count = document.querySelector("#community-count");
  const empty = document.querySelector("#community-empty");
  const analyzeButton = document.querySelector("#analyze-community");
  const addError = document.querySelector("#community-add-error");
  const reports = [];

  const render = () => {
    list.replaceChildren();
    reports.forEach((report, index) => {
      const item = document.createElement("li");
      item.className = "community-report";
      const pin = document.createElement("span");
      pin.className = "mini-pin";
      pin.setAttribute("aria-hidden", "true");
      const copy = document.createElement("p");
      copy.textContent = `${report.area || "Zona no indicada"} · ${report.note}`;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "remove-report";
      remove.textContent = "Quitar";
      remove.setAttribute("aria-label", `Quitar aporte ${index + 1}`);
      remove.addEventListener("click", () => {
        reports.splice(index, 1);
        render();
      });
      item.append(pin, copy, remove);
      list.append(item);
    });
    reportInput.value = JSON.stringify(reports);
    count.textContent = `${reports.length} ${reports.length === 1 ? "aporte" : "aportes"}`;
    empty.hidden = reports.length > 0;
    analyzeButton.disabled = reports.length < 2;
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const note = noteInput.value.trim();
    if (!note) {
      noteInput.focus();
      return;
    }
    if (reports.length >= 50) {
      addError.textContent = "Esta sesión admite hasta 50 aportes anónimos.";
      return;
    }
    addError.textContent = "";
    reports.push({ area: areaInput.value.trim(), note });
    form.reset();
    noteInput.focus();
    render();
  });
  render();
}

function setupInventoryPreview() {
  const form = document.querySelector("#inventory-form");
  if (!form) return;
  const fields = ["week_1", "week_2", "week_3", "week_4", "on_hand", "lead_days"]
    .map((name) => form.elements.namedItem(name));
  const render = () => {
    const values = fields.map((field) => field.value.trim());
    if (values.some((value) => value === "" || !Number.isFinite(Number(value)))) {
      document.querySelector("#reorder-point").textContent = "—";
      document.querySelector("#lead-demand").textContent = "—";
      document.querySelector("#safety-buffer").textContent = "—";
      document.querySelector("#reorder-message").textContent =
        "Completa las ventas para ver un punto de reposición orientativo.";
      return;
    }
    const [week1, week2, week3, week4, onHand, leadDays] = values.map(Number);
    if (Math.min(week1, week2, week3, week4, onHand) < 0 || leadDays < 1) return;
    const average = (week1 + week2 + week3 + week4) / 4;
    const leadDemand = average * leadDays / 7;
    const buffer = average;
    const reorderPoint = Math.ceil(leadDemand + buffer);
    const unit = document.querySelector("#unit").value.trim() || "unidades";
    document.querySelector("#reorder-point").textContent = `${reorderPoint} ${unit}`;
    document.querySelector("#lead-demand").textContent = `${leadDemand.toFixed(1)} ${unit}`;
    document.querySelector("#safety-buffer").textContent = `${buffer.toFixed(1)} ${unit}`;
    document.querySelector("#reorder-message").textContent = onHand <= reorderPoint
      ? "La existencia está en el umbral o por debajo; revisa tiempos, caja y pedido mínimo."
      : `Hay ${onHand - reorderPoint} ${unit} por encima del umbral orientativo.`;
  };
  form.addEventListener("input", render);
  render();
}

function setupImpactPreview() {
  const form = document.querySelector("#impact-form");
  if (!form) return;
  const number = (name) => Number(form.elements.namedItem(name).value);
  const percent = (numerator, denominator) => denominator > 0
    ? `${new Intl.NumberFormat("es", { maximumFractionDigits: 1 }).format(numerator / denominator * 100)}%`
    : "Sin base";
  const render = () => {
    const participants = number("participants");
    const businesses = number("businesses");
    const baseline = number("baseline_sales");
    const followup = number("followup_sales");
    document.querySelector("#completion-rate").textContent =
      percent(number("completed"), participants);
    document.querySelector("#adoption-rate").textContent =
      percent(number("adopting"), businesses);
    const salesDisplay = baseline > 0
      ? `${followup >= baseline ? "+" : ""}${new Intl.NumberFormat("es", {
        maximumFractionDigits: 1,
      }).format((followup - baseline) / baseline * 100)}%`
      : "Sin línea base";
    document.querySelector("#sales-change").textContent = salesDisplay;
  };
  form.addEventListener("input", render);
  render();
}

function setupSpeechOutput() {
  const button = document.querySelector("#speak-result");
  const result = document.querySelector("#result-text");
  if (!button || !result) return;
  button.addEventListener("click", () => {
    if (!("speechSynthesis" in window)) {
      button.textContent = "La lectura en voz alta no está disponible en este navegador.";
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(result.textContent);
    utterance.lang = "es";
    window.speechSynthesis.speak(utterance);
  });
}

updateModelStatus();
setupAssistForm();
setupWalkabilityPreview();
setupNoticeWordCount();
setupConsultationCount();
setupSpeechRecognition();
setupCommunityMap();
setupInventoryPreview();
setupImpactPreview();
setupSpeechOutput();
