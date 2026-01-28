// Validación de campos del formulario

/**
 * Valida que un RUC/DNI tenga el formato correcto (8 u 11 dígitos)
 * @param {string} ruc
 * @returns {boolean}
 */
export function isValidRUC(ruc) {
  if (!ruc) return false;
  const rucPattern = /^(\d{8}|\d{11})$/;
  return rucPattern.test(String(ruc).trim());
}

/**
 * Valida número según tipo de documento (RUC=11, DNI=8)
 * @param {string} docType
 * @param {string} number
 * @returns {boolean}
 */
export function isValidDocNumber(docType, number) {
  if (!number) return false;
  const n = String(number).trim();
  if (docType === "DNI") return /^\d{8}$/.test(n);
  return /^\d{11}$/.test(n); // default RUC
}

/**
 * Valida que un email tenga formato correcto
 */
export function isValidEmail(email) {
  if (!email) return false;
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailPattern.test(String(email).trim());
}

/**
 * Valida celular (9 dígitos)
 */
export function isValidPhone(phone) {
  if (!phone) return false;
  const phonePattern = /^\d{9}$/;
  return phonePattern.test(String(phone).trim());
}

/**
 * Valida que un campo no esté vacío
 */
export function isNotEmpty(value) {
  return value && String(value).trim().length > 0;
}

/**
 * Valida datos generales del cliente
 * @param {Object} clientData {docType, ruc, razonSocial, direccion}
 */
export function validateClientData(clientData) {
  const errors = [];
  const docType = clientData.docType || (String(clientData.ruc || "").trim().length === 8 ? "DNI" : "RUC");

  if (!isNotEmpty(clientData.ruc)) {
    errors.push("El número de documento es obligatorio");
  } else if (!isValidDocNumber(docType, clientData.ruc)) {
    errors.push("El número de documento no coincide con el tipo (RUC=11, DNI=8)");
  }

  if (!isNotEmpty(clientData.razonSocial)) {
    errors.push("La razón social es obligatoria");
  }

  if (!isNotEmpty(clientData.direccion)) {
    errors.push("La dirección es obligatoria");
  }

  return { isValid: errors.length === 0, errors };
}

/**
 * Valida datos de contacto
 */
export function validateContact(contactData, isRequired = true) {
  const errors = [];
  const hasData =
    isNotEmpty(contactData.nombre) ||
    isNotEmpty(contactData.celular) ||
    isNotEmpty(contactData.email);

  if (!isRequired && !hasData) {
    return { isValid: true, errors: [] };
  }

  if (isRequired || hasData) {
    if (!isNotEmpty(contactData.nombre)) errors.push("El nombre del contacto es obligatorio");

    if (!isNotEmpty(contactData.celular)) {
      errors.push("El celular es obligatorio");
    } else if (!isValidPhone(contactData.celular)) {
      errors.push("El celular debe tener 9 dígitos");
    }

    if (!isNotEmpty(contactData.email)) {
      errors.push("El email es obligatorio");
    } else if (!isValidEmail(contactData.email)) {
      errors.push("El email no es válido");
    }
  }

  return { isValid: errors.length === 0, errors };
}

/**
 * Valida todos los datos de un cliente
 */
export function validateFullClient(fullClientData) {
  const allErrors = [];

  const clientValidation = validateClientData({
    docType: fullClientData.docType,
    ruc: fullClientData.ruc,
    razonSocial: fullClientData.razonSocial,
    direccion: fullClientData.direccion,
  });

  if (!clientValidation.isValid) allErrors.push(...clientValidation.errors);

  const contact1Validation = validateContact(
    {
      nombre: fullClientData.contacto1Nombre,
      celular: fullClientData.contacto1Celular,
      email: fullClientData.contacto1Email,
    },
    true
  );

  if (!contact1Validation.isValid) {
    allErrors.push(...contact1Validation.errors.map((e) => `Contacto 1: ${e}`));
  }

  const contact2Validation = validateContact(
    {
      nombre: fullClientData.contacto2Nombre,
      celular: fullClientData.contacto2Celular,
      email: fullClientData.contacto2Email,
    },
    false
  );

  if (!contact2Validation.isValid) {
    allErrors.push(...contact2Validation.errors.map((e) => `Contacto 2: ${e}`));
  }

  return { isValid: allErrors.length === 0, errors: allErrors };
}
