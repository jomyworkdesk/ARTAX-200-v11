const LOGO_CID = "artax-logo";

const escapeHtml = (value) =>
    String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

const buildMailHeader = (organization) => `
    <div style="padding:12px 26px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;table-layout:fixed;">
        <tr>
          <td width="128" valign="middle">
            <img src="cid:${LOGO_CID}" alt="ARTAX e-Invoicing" width="128" style="display:block;width:128px;max-width:100%;height:auto;border:0;">
          </td>
          <td align="right" valign="middle" style="padding-left:16px;text-align:right;color:#111827;font-size:16px;line-height:22px;font-weight:700;overflow-wrap:anywhere;word-break:break-word;">
            ${escapeHtml(String(organization || "").trim())}
          </td>
        </tr>
      </table>
    </div>
`;

module.exports = { LOGO_CID, escapeHtml, buildMailHeader };
