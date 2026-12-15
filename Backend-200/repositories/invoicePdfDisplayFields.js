const trimmed = (column) => `NULLIF(LTRIM(RTRIM(CONVERT(nvarchar(max), ${column}))), N'')`;

// Numeric storage can drop the leading zeros of an eight-digit transaction code.
const transactionCode = (column) => {
    const code = trimmed(column);
    return `CASE WHEN LEN(${code}) < 8 AND ${code} NOT LIKE N'%[^0-9]%'
                 THEN RIGHT(N'00000000' + ${code}, 8) ELSE ${code} END`;
};

// Each detail query uses e for the document row. A code can have multiple mappings.
const displayName = (table, column, alias, normalize = trimmed) => `(
                SELECT TOP (1) ${trimmed("m.[DisplayName]")}
                FROM [${table}] m
                WHERE ${normalize("m.[Value]")} = ${normalize(`e.[${column}]`)}
                  AND ${trimmed("m.[DisplayName]")} IS NOT NULL
                ORDER BY m.[AutoIndex]
            ) AS [${alias}]`;

module.exports = [
    displayName("EM_PaymentTypeCode", "payment_means_type_code", "PaymentTypeDisplayName"),
    displayName("EM_UnitOfMeasure_UNECE", "invoiced_qty_uom_code", "UnitDisplayName"),
    displayName("EM_VATCategoryCode", "item_vat_cat_code", "ItemVatCategoryDisplayName"),
    displayName("EM_VATCategoryCode", "vat_cat_code", "VatCategoryDisplayName"),
    displayName("EM_InvoiceTypeCode", "invoice_type_code", "InvoiceTypeDisplayName"),
    displayName("EM_InvoiceTransactionType", "invoice_txn_type_code", "InvoiceTransactionTypeDisplayName", transactionCode)
].join(",\n            ");
