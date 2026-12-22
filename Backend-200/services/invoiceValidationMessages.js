const errorRepository = require("../repositories/eInvoiceErrorRepository");

const extractValidationErrors = (responseMessage) => {
    const errors = new Map();
    const pattern = /\[Text\s*=\s*\[\s*([\w.-]+)\s*\](?:\s*-\s*([^\]]*))?/gi;

    for (const [, code, detail] of String(responseMessage || "").matchAll(pattern)) {
        const key = code.toLowerCase();
        if (!errors.has(key)) {
            errors.set(key, detail?.trim() || code);
        }
    }
    return errors;
};

const resolveValidationErrors = async (responseMessages) => {
    const errorsByMessage = responseMessages.map(extractValidationErrors);
    const codes = new Set(errorsByMessage.flatMap((errors) => [...errors.keys()]));
    const messages = new Map();

    if (codes.size) {
        try {
            const rows = await errorRepository.getErrorMessagesByCodes([...codes]);
            for (const { code, message } of rows) {
                if (message?.trim()) messages.set(code, message.trim());
            }
        } catch (error) {
            console.error("Failed to load invoice error messages:", error.message);
        }
    }

    return errorsByMessage.map((errors) =>
        Array.from(errors, ([code, fallback]) => ({
            code,
            message: messages.get(code) || fallback
        }))
    );
};

module.exports = { resolveValidationErrors };
