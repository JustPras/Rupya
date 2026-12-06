use crate::compile_cached;
use crate::types::BankMutationResult;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::sync::OnceLock;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrokerTradeItem {
    pub action: String,
    pub ticker: String,
    pub lots: f64,
    pub price: f64,
    pub fee: f64,
    pub net_amount: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrokerHoldingItem {
    pub ticker: String,
    pub name: String,
    pub lots: f64,
    pub shares: f64,
    pub avg_buy_price: f64,
    pub current_price: f64,
    pub buying_value: f64,
    pub market_value: f64,
    #[serde(rename = "unrealizedPnLRp")]
    pub unrealized_pnl_rp: f64,
    #[serde(rename = "unrealizedPnLPct")]
    pub unrealized_pnl_pct: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrokerExtractionResult {
    pub broker_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub document_type: Option<String>,
    pub trade_date: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub period: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub client_name: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sid: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rdn_bank: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rdn_account_number: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rdn_cash_balance: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub total_portfolio_value: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub total_buying_value: Option<f64>,
    #[serde(
        rename = "totalUnrealizedPnL",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub total_unrealized_pn_l: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub holdings: Option<Vec<BrokerHoldingItem>>,
    pub trades: Vec<BrokerTradeItem>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub raw_text: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub summary_note: Option<String>,
}

/// Format integer amount with Indonesian dot thousands separator (e.g. `1000000` -> `1.000.000`).
pub fn format_idr(value: f64) -> String {
    let rounded = value.round() as i64;
    let neg = rounded < 0;
    let digits = rounded.unsigned_abs().to_string();
    let mut grouped = String::with_capacity(digits.len() + digits.len() / 3);
    for (idx, ch) in digits.chars().rev().enumerate() {
        if idx > 0 && idx % 3 == 0 {
            grouped.push('.');
        }
        grouped.push(ch);
    }
    let ordered: String = grouped.chars().rev().collect();
    if neg {
        format!("-{ordered}")
    } else {
        ordered
    }
}

pub fn deterministic_bank_parse(text: &str, source_app_hint: Option<&str>) -> BankMutationResult {
    let lower = text.to_lowercase();

    static AMT_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static AMT_FALLBACK_RE: OnceLock<Option<Regex>> = OnceLock::new();

    let mut amount = 0.0;
    if let Some(m) = compile_cached(
        &AMT_RE,
        r"(?i)(?:rp\.?|idr|sebesar|sebesar rp|sebesar idr|nominal|total)?\s*([0-9]{1,3}(?:\.[0-9]{3})+|[0-9]{4,})(?:,[0-9]{2})?",
    )
    .and_then(|re| re.captures(text))
    .and_then(|c| c.get(1))
    {
        amount = m.as_str().replace('.', "").parse::<f64>().unwrap_or(0.0);
    } else if let Some(m) = compile_cached(&AMT_FALLBACK_RE, r"(?i)(?:rp\.?|idr)\s*([0-9]+)")
        .and_then(|re| re.captures(text))
        .and_then(|c| c.get(1))
    {
        amount = m.as_str().parse::<f64>().unwrap_or(0.0);
    }

    let mut tx_type = "EXPENSE";
    let mut category = "General";

    static INCOME_MASUK_RE: OnceLock<Option<Regex>> = OnceLock::new();
    let has_split_income_masuk = compile_cached(
        &INCOME_MASUK_RE,
        r"(?i)\b(?:dana|uang|saldo|transfer)\b[^\n]{0,40}\bmasuk\b",
    )
    .map(|re| re.is_match(text))
    .unwrap_or(false);

    if lower.contains("top up rdn")
        || lower.contains("topup rdn")
        || (lower.contains("transfer") && lower.contains("rdn"))
        || (lower.contains("kantong") && lower.contains("rdn"))
    {
        tx_type = "TRANSFER";
        category = "Investment Top-Up";
    } else if lower.contains("bunga kantong")
        || lower.contains("bunga tabungan")
        || lower.contains("bunga simpanan")
    {
        tx_type = "INCOME";
        category = "Interest & Dividends";
    } else if lower.contains("pajak bunga") {
        tx_type = "EXPENSE";
        category = "Tax & Fees";
    } else if lower.contains("transfer masuk")
        || lower.contains("dana masuk")
        || lower.contains("uang masuk")
        || lower.contains("masuk ke rekening")
        || lower.contains("saldo bertambah")
        || lower.contains("diterima dari")
        || lower.contains("kredit")
        || lower.contains("cashback")
        || has_split_income_masuk
        || (lower.contains("bi-fast") && lower.contains("dari"))
    {
        tx_type = "INCOME";
        if lower.contains("pt") || lower.contains("salary") || lower.contains("gaji") {
            category = "Salary & Freelance";
        } else if lower.contains("cashback") || lower.contains("reward") {
            category = "Cashback & Rewards";
        } else {
            category = "Income";
        }
    } else if lower.contains("qris")
        || lower.contains("pembayaran")
        || lower.contains("debit")
        || lower.contains("berhasil")
        || lower.contains("terpotong")
        || lower.contains("uang keluar")
        || lower.contains("transaksi")
    {
        tx_type = "EXPENSE";
        if lower.contains("kopi")
            || lower.contains("coffee")
            || lower.contains("makan")
            || lower.contains("resto")
            || lower.contains("cafe")
            || lower.contains("gofood")
            || lower.contains("shopeefood")
            || lower.contains("f&b")
        {
            category = "Food & Beverage";
        } else if lower.contains("transport")
            || lower.contains("grab")
            || lower.contains("gojek")
            || lower.contains("goride")
            || lower.contains("gocar")
            || lower.contains("m-tix")
        {
            category = "Transport";
        } else if lower.contains("alfamart")
            || lower.contains("indomaret")
            || lower.contains("supermarket")
            || lower.contains("hypermart")
        {
            category = "Groceries";
        } else if lower.contains("pln")
            || lower.contains("listrik")
            || lower.contains("pdam")
            || lower.contains("pulsa")
        {
            category = "Bills & Utilities";
        } else {
            category = "Shopping";
        }
    }

    let app_hint = source_app_hint.unwrap_or("").to_lowercase();
    let bank_name = if lower.contains("mandiri")
        || lower.contains("livin")
        || app_hint.contains("mandiri")
    {
        "Mandiri Livin'"
    } else if lower.contains("brimo") || lower.contains("bri") || app_hint.contains("bri") {
        "BRImo"
    } else if lower.contains("bni") || app_hint.contains("bni") {
        "BNI Mobile"
    } else if lower.contains("jago") || app_hint.contains("jago") || lower.contains("kantong") {
        if lower.contains("rdn") || lower.contains("stockbit") {
            "RDN Stockbit Jago"
        } else if lower.contains("nabung") || lower.contains("terkunci") {
            "Bank Jago (Kantong Nabung)"
        } else if lower.contains("belanja") || lower.contains("bayar") {
            "Bank Jago (Kantong Belanja)"
        } else {
            "Bank Jago (Kantong Utama)"
        }
    } else if lower.contains("gopay")
        || lower.contains("gojek")
        || app_hint.contains("gojek")
        || app_hint.contains("gopay")
    {
        "GoPay Utama"
    } else if lower.contains("ovo") || app_hint.contains("ovo") {
        "OVO"
    } else if lower.contains("dana") || app_hint.contains("dana") {
        "DANA"
    } else if lower.contains("shopeepay") || lower.contains("shopee") || app_hint.contains("shopee")
    {
        "ShopeePay"
    } else if lower.contains("seabank") {
        "SeaBank"
    } else if lower.contains("flip") {
        "Flip"
    } else if lower.contains("jenius") || lower.contains("btpn") {
        "Jenius BTPN"
    } else if lower.contains("rdn") || lower.contains("stockbit") {
        "RDN Stockbit BCA"
    } else {
        "BCA Tahapan"
    };

    static AT_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static TO_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static FROM_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static FOR_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static CLEAN_TRAIL_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static CLEAN_VIA_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static CLEAN_KE_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static CLEAN_DARI_RE: OnceLock<Option<Regex>> = OnceLock::new();

    let at_match = compile_cached(&AT_RE, r"(?i)di\s+([^,.\n]+)")
        .and_then(|re| re.captures(text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().trim().to_string());
    let to_match = compile_cached(&TO_RE, r"(?i)ke\s+(?:rekening\s+)?([^,.\n]+)")
        .and_then(|re| re.captures(text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().trim().to_string());
    let from_match = compile_cached(&FROM_RE, r"(?i)dari\s+(?:rekening\s+)?([^,.\n]+)")
        .and_then(|re| re.captures(text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().trim().to_string());
    let for_match = compile_cached(&FOR_RE, r"(?i)untuk\s+([^,.\n]+)")
        .and_then(|re| re.captures(text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().trim().to_string());

    static KET_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static KET_TO_RE: OnceLock<Option<Regex>> = OnceLock::new();
    let ket_match = compile_cached(&KET_RE, r"(?i)\bket\s*:\s*([^\n]+)")
        .and_then(|re| re.captures(text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().trim().to_string());

    let mut merchant_or_sender = if tx_type == "INCOME" && from_match.is_some() {
        from_match.unwrap_or_default()
    } else if tx_type == "INCOME" && ket_match.is_some() {
        let raw_ket = ket_match.unwrap_or_default();
        if let Some(re) = compile_cached(&KET_TO_RE, r"(?i)\bto\s+.*") {
            re.replace(&raw_ket, "").trim().to_string()
        } else {
            raw_ket
        }
    } else if let Some(v) = at_match {
        v
    } else if let Some(v) = to_match {
        v
    } else if let Some(v) = for_match {
        v
    } else {
        from_match.unwrap_or_default()
    };

    if !merchant_or_sender.is_empty() {
        if let Some(re) = compile_cached(
            &CLEAN_TRAIL_RE,
            r"(?i)\b(berhasil|telah|sukses|pada|sebesar|rp|idr|ke|melalui|via)\b.*",
        ) {
            merchant_or_sender = re.replace(&merchant_or_sender, "").into_owned();
        }
        if let Some(re) = compile_cached(&CLEAN_VIA_RE, r"(?i)\bvia\s+kantong\b.*") {
            merchant_or_sender = re.replace(&merchant_or_sender, "").into_owned();
        }
        if let Some(re) = compile_cached(&CLEAN_KE_RE, r"(?i)\bke\s+kantong\b.*") {
            merchant_or_sender = re.replace(&merchant_or_sender, "").into_owned();
        }
        if let Some(re) = compile_cached(&CLEAN_DARI_RE, r"(?i)\bdari\s+kantong\b.*") {
            merchant_or_sender = re.replace(&merchant_or_sender, "").into_owned();
        }
        merchant_or_sender = merchant_or_sender.trim().to_string();
    }

    static TO_HINT_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static TOP_UP_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static FROM_HINT_RE: OnceLock<Option<Regex>> = OnceLock::new();

    let mut destination_hint = compile_cached(
        &TO_HINT_RE,
        r"(?i)\bke\s+(?:rekening\s+|kantong\s+|e-wallet\s+|wallet\s+)?([a-zA-Z0-9\s()&'-]+?)(?:\s+(?:dari|sebesar|rp|idr|via|berhasil|sukses|pada)|$)",
    )
    .and_then(|re| re.captures(text))
    .and_then(|c| c.get(1))
    .map(|m| m.as_str().trim().to_string());

    if destination_hint.is_none() {
        destination_hint = compile_cached(
            &TOP_UP_RE,
            r"(?i)\b(?:top\s*up|topup|isi\s*saldo)\s+(?:saldo\s+)?([a-zA-Z0-9\s()&'-]+?)(?:\s+(?:sebesar|rp|idr|dari|via|berhasil|sukses)|$)",
        )
        .and_then(|re| re.captures(text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().trim().to_string());
    }

    let source_hint = compile_cached(
        &FROM_HINT_RE,
        r"(?i)\bdari\s+(?:rekening\s+|kantong\s+|e-wallet\s+|wallet\s+)?([a-zA-Z0-9\s()&'-]+?)(?:\s+(?:ke|sebesar|rp|idr|via|berhasil|sukses|pada)|$)",
    )
    .and_then(|re| re.captures(text))
    .and_then(|c| c.get(1))
    .map(|m| m.as_str().trim().to_string());

    let is_transfer_candidate = tx_type == "TRANSFER"
        || category == "Investment Top-Up"
        || lower.contains("transfer")
        || lower.contains("top up")
        || lower.contains("topup")
        || lower.contains("isi saldo")
        || lower.contains("bi-fast")
        || lower.contains("pindah kantong")
        || (tx_type == "INCOME"
            && source_hint.is_some()
            && (lower.contains("dari bca")
                || lower.contains("dari mandiri")
                || lower.contains("dari jago")
                || lower.contains("dari bri")))
        || (tx_type == "EXPENSE"
            && destination_hint.is_some()
            && (lower.contains("ke jago")
                || lower.contains("ke bca")
                || lower.contains("ke mandiri")
                || lower.contains("ke gopay")
                || lower.contains("ke ovo")
                || lower.contains("ke dana")
                || lower.contains("ke shopeepay")
                || lower.contains("ke rdn")));

    BankMutationResult {
        tx_type: tx_type.to_string(),
        amount,
        bank_name: bank_name.to_string(),
        category: category.to_string(),
        description: text.to_string(),
        merchant_or_sender: if merchant_or_sender.is_empty() {
            None
        } else {
            Some(merchant_or_sender)
        },
        source_app: source_app_hint.map(|s| s.to_string()),
        destination_hint,
        source_hint,
        is_transfer_candidate: Some(is_transfer_candidate),
    }
}

pub fn deterministic_broker_parse(
    text: &str,
    broker_hint: Option<&str>,
    default_date: &str,
) -> BrokerExtractionResult {
    let lower = text.to_lowercase();
    let broker_name = if lower.contains("stockbit") {
        "PT. Stockbit Sekuritas Digital"
    } else if lower.contains("ajaib") {
        "Ajaib Sekuritas"
    } else if lower.contains("ipot") || lower.contains("indopremier") {
        "Indo Premier (IPOT)"
    } else if lower.contains("mandiri") {
        "Mandiri Sekuritas"
    } else if lower.contains("mirae") {
        "Mirae Asset Sekuritas"
    } else if lower.contains("bca sekuritas") {
        "BCA Sekuritas"
    } else {
        broker_hint.unwrap_or("PT. Stockbit Sekuritas Digital")
    };

    let is_soa = lower.contains("statement of account")
        || lower.contains("portfolio statement")
        || lower.contains("cash investor")
        || lower.contains("buying value")
        || lower.contains("close buying value")
        || lower.contains("portofolio")
        || lower.contains("daftar saham")
        || lower.contains("holdings");

    if is_soa {
        let soa = parse_stockbit_soa(text, broker_name, default_date);
        let has_holdings = soa.holdings.as_ref().is_some_and(|h| !h.is_empty());
        if !soa.trades.is_empty() || has_holdings {
            return soa;
        }
        let tc = parse_trade_confirmation(text, broker_name, default_date);
        if !tc.trades.is_empty() {
            return tc;
        }
        return soa;
    }

    let tc = parse_trade_confirmation(text, broker_name, default_date);
    if !tc.trades.is_empty() {
        return tc;
    }

    let soa = parse_stockbit_soa(text, broker_name, default_date);
    let has_holdings = soa.holdings.as_ref().is_some_and(|h| !h.is_empty());
    if !soa.trades.is_empty() || has_holdings {
        return soa;
    }

    tc
}

pub fn parse_stockbit_soa(
    text: &str,
    broker_name: &str,
    default_date: &str,
) -> BrokerExtractionResult {
    static CLIENT_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static SID_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static BANK_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static CASH_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static PORT_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static TOTAL_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static HEADER_STRIP_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static STOCK_ROW_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static WS_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static TRAILING_CODE_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static TICKER_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static NUM_MATCH_RE: OnceLock<Option<Regex>> = OnceLock::new();

    let client_name = compile_cached(
        &CLIENT_RE,
        r"(?i)Client\s+[0-9]+\s+([A-Z\s]+?)(?:\r|\n|Address|JL)",
    )
    .and_then(|re| re.captures(text))
    .and_then(|c| c.get(1))
    .map(|m| m.as_str().trim().to_string())
    .unwrap_or_else(|| "NASABAH TERDAFTAR".to_string());

    let sid = compile_cached(&SID_RE, r"(?i)SID\s*([A-Z0-9]+)")
        .and_then(|re| re.captures(text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().trim().to_string())
        .unwrap_or_else(|| "IDD0000000000".to_string());

    let (rdn_bank, rdn_account_number) =
        match compile_cached(&BANK_RE, r"(?i)(JAGO|BCA|MANDIRI|CIMB)\s+([0-9]{8,16})")
            .and_then(|re| re.captures(text))
        {
            Some(c) => {
                let b = c
                    .get(1)
                    .map(|m| m.as_str().to_uppercase())
                    .unwrap_or_default();
                let bank = if b == "JAGO" {
                    "Bank Jago".to_string()
                } else {
                    format!("Bank {b}")
                };
                let acc = c
                    .get(2)
                    .map(|m| m.as_str().trim().to_string())
                    .unwrap_or_default();
                (bank, acc)
            }
            None => ("Bank RDN".to_string(), "1000000000".to_string()),
        };

    let rdn_cash_balance = compile_cached(
        &CASH_RE,
        r"(?i)Cash(?:\s+Investor)?\s+([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]+)?|[0-9]{4,})",
    )
    .and_then(|re| re.captures(text))
    .and_then(|c| c.get(1))
    .map(|m| m.as_str().replace(',', "").parse::<f64>().unwrap_or(0.0))
    .unwrap_or(0.0);

    let mut total_portfolio_value = compile_cached(
        &PORT_RE,
        r"(?i)Portfolio\s+([0-9]{1,3}(?:,[0-9]{3})+|[0-9]{4,})",
    )
    .and_then(|re| re.captures(text))
    .and_then(|c| c.get(1))
    .map(|m| m.as_str().replace(',', "").parse::<f64>().unwrap_or(0.0))
    .unwrap_or(0.0);

    let mut total_buying_value = 0.0;
    if let Some(c) = compile_cached(
        &TOTAL_RE,
        r"(?i)T\s*O\s*T\s*A\s*L\s+([0-9]{1,3}(?:,[0-9]{3})+)\s+([0-9]{1,3}(?:,[0-9]{3})+)\s+([-\+]?[0-9]{1,3}(?:,[0-9]{3})+)",
    )
    .and_then(|re| re.captures(text))
    {
        total_buying_value = c
            .get(1)
            .and_then(|m| m.as_str().replace(',', "").parse::<f64>().ok())
            .unwrap_or(0.0);
        total_portfolio_value = c
            .get(2)
            .and_then(|m| m.as_str().replace(',', "").parse::<f64>().ok())
            .unwrap_or(total_portfolio_value);
    }

    let total_unrealized_pnl = total_portfolio_value - total_buying_value;

    let mut portfolio_section = text
        .find("PORTFOLIO STATEMENT")
        .map(|pos| &text[pos..])
        .unwrap_or(text)
        .to_string();
    if let Some(re) = compile_cached(
        &HEADER_STRIP_RE,
        r"(?is)PORTFOLIO STATEMENT.*?Market Value \(Rp\.\) %",
    ) {
        portfolio_section = re.replace(&portfolio_section, "").into_owned();
    }

    let mut holdings: Vec<BrokerHoldingItem> = Vec::new();
    if let Some(re) = compile_cached(
        &STOCK_ROW_RE,
        r"\n([A-Z]{3,6}(?:-[A-Z0-9]+)?)\s+((?s:.)*?)\s+([0-9]{1,3}(?:,[0-9]{3})*|[0-9]+)\s+([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?|[0-9]+(?:\.[0-9]+)?)\s+([0-9]{1,3}(?:,[0-9]{3})*|[0-9]+)\s+([0-9]{1,3}(?:,[0-9]{3})*|[0-9]+)\s+([0-9]{1,3}(?:,[0-9]{3})*|[0-9]+)\s+([-\+]?[0-9]{1,3}(?:,[0-9]{3})*)\s+([-\+]?[0-9]+(?:\.[0-9]+)?)",
    ) {
        for c in re.captures_iter(&portfolio_section) {
            let mut ticker = c
                .get(1)
                .map(|m| m.as_str().trim().to_uppercase())
                .unwrap_or_default();
            if !ticker.ends_with(".JK") {
                ticker.push_str(".JK");
            }
            let raw_desc = c.get(2).map(|m| m.as_str().trim()).unwrap_or("");
            let mut raw_name = match compile_cached(&WS_RE, r"\s+") {
                Some(ws) => ws.replace_all(raw_desc, " ").into_owned(),
                None => raw_desc.to_string(),
            };
            if let Some(tr) = compile_cached(&TRAILING_CODE_RE, r"\s+[A-Z]$") {
                raw_name = tr.replace(&raw_name, "").into_owned();
            }

            let parse_comma_f = |idx: usize| -> f64 {
                c.get(idx)
                    .map(|m| m.as_str().replace(',', "").parse::<f64>().unwrap_or(0.0))
                    .unwrap_or(0.0)
            };

            let shares = parse_comma_f(3);
            let lots = (shares / 100.0 * 100.0).round() / 100.0;
            let avg_buy_price = parse_comma_f(4);
            let current_price = parse_comma_f(5);
            let buying_value = parse_comma_f(6);
            let market_value = parse_comma_f(7);
            let unrealized_pnl_rp = parse_comma_f(8);
            let unrealized_pnl_pct = parse_comma_f(9) / 100.0;

            holdings.push(BrokerHoldingItem {
                name: if raw_name.is_empty() {
                    format!("{} Assets", ticker.replace(".JK", ""))
                } else {
                    raw_name
                },
                ticker,
                lots,
                shares,
                avg_buy_price,
                current_price,
                buying_value,
                market_value,
                unrealized_pnl_rp,
                unrealized_pnl_pct,
            });
        }
    }

    if holdings.is_empty() {
        let exclude: HashSet<&'static str> = [
            "CASH", "TOTAL", "NAME", "DATE", "TIME", "PAGE", "BANK", "JAGO", "ACCN", "SEKU",
            "INFO", "PORT", "NOTE", "TYPE", "STAT", "OPEN", "HIGH", "LOW", "LAST", "AVG", "FROM",
            "USER", "DESC", "CODE", "PRICE", "AMOUNT", "LOTS", "LOT", "SHARE",
        ]
        .into_iter()
        .collect();

        for line in text.lines() {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                continue;
            }
            let Some(tm) = compile_cached(&TICKER_RE, r"\b([A-Z]{4}(?:-[A-Z0-9]+)?)(?:\.JK)?\b")
                .and_then(|re| re.captures(trimmed))
                .and_then(|c| c.get(1))
            else {
                continue;
            };
            let ticker_raw = tm.as_str().to_uppercase();
            if exclude.contains(ticker_raw.as_str()) {
                continue;
            }

            let Some(num_re) = compile_cached(
                &NUM_MATCH_RE,
                r"(?:[0-9]{1,3}(?:[,.][0-9]{3})+|[0-9]+(?:\.[0-9]+)?)",
            ) else {
                continue;
            };
            let parsed_nums: Vec<f64> = num_re
                .find_iter(trimmed)
                .filter_map(|m| {
                    let n = m.as_str();
                    let parsed = if n.contains(',') && n.contains('.') {
                        n.replace(',', "").parse::<f64>().ok()
                    } else if n.contains('.') {
                        n.replace('.', "").parse::<f64>().ok()
                    } else if n.contains(',') {
                        n.replace(',', "").parse::<f64>().ok()
                    } else {
                        n.parse::<f64>().ok()
                    };
                    parsed.filter(|v| *v > 0.0)
                })
                .collect();

            if parsed_nums.len() >= 2 {
                let num1 = parsed_nums[0];
                let num2 = parsed_nums[1];
                let mut lots = if num1 >= 100.0 && (num1 % 100.0).abs() < f64::EPSILON {
                    num1 / 100.0
                } else {
                    num1
                };
                let mut price = num2;
                if num1 > 100.0 && num2 <= 1000.0 && (num1 % 100.0).abs() >= f64::EPSILON {
                    price = num1;
                    lots = num2;
                }

                let clean_ticker = if ticker_raw.ends_with(".JK") {
                    ticker_raw.clone()
                } else {
                    format!("{ticker_raw}.JK")
                };
                let buying_value = lots * 100.0 * price;
                holdings.push(BrokerHoldingItem {
                    ticker: clean_ticker,
                    name: format!("{ticker_raw} Assets"),
                    lots,
                    shares: lots * 100.0,
                    avg_buy_price: price,
                    current_price: price,
                    buying_value,
                    market_value: buying_value,
                    unrealized_pnl_rp: 0.0,
                    unrealized_pnl_pct: 0.0,
                });
            }
        }
    }

    let trades: Vec<BrokerTradeItem> = holdings
        .iter()
        .map(|h| BrokerTradeItem {
            action: "BUY".to_string(),
            ticker: h.ticker.clone(),
            lots: h.lots,
            price: h.avg_buy_price,
            fee: 0.0,
            net_amount: h.buying_value,
        })
        .collect();

    let summary_note = if !holdings.is_empty() {
        format!(
            "Statement of Account {broker_name}: {} Saham Terdeteksi • Saldo RDN {rdn_bank} Rp {}",
            holdings.len(),
            format_idr(rdn_cash_balance)
        )
    } else {
        "Tidak ditemukan baris portofolio saham pada teks ini. Pastikan menyalin tabel portofolio yang memuat kode saham (misal: BBRI, ASII, GOTO), jumlah lot, dan harga beli.".to_string()
    };

    BrokerExtractionResult {
        broker_name: broker_name.to_string(),
        document_type: Some("STATEMENT_OF_ACCOUNT".to_string()),
        trade_date: default_date.to_string(),
        period: Some("Bulan Berjalan".to_string()),
        client_name: Some(client_name),
        sid: Some(sid),
        rdn_bank: Some(rdn_bank),
        rdn_account_number: Some(rdn_account_number),
        rdn_cash_balance: Some(rdn_cash_balance),
        total_portfolio_value: Some(total_portfolio_value),
        total_buying_value: Some(total_buying_value),
        total_unrealized_pn_l: Some(total_unrealized_pnl),
        holdings: Some(holdings),
        trades,
        raw_text: Some(text.to_string()),
        summary_note: Some(summary_note),
    }
}

pub fn parse_trade_confirmation(
    text: &str,
    broker_name: &str,
    default_date: &str,
) -> BrokerExtractionResult {
    static DIV_RE: OnceLock<Option<Regex>> = OnceLock::new();
    static TRADE_RE1: OnceLock<Option<Regex>> = OnceLock::new();
    static TRADE_RE2: OnceLock<Option<Regex>> = OnceLock::new();

    let lower = text.to_lowercase();
    let mut trades: Vec<BrokerTradeItem> = Vec::new();

    if lower.contains("dividen") || lower.contains("dividend") {
        let div_amount = compile_cached(
            &DIV_RE,
            r"(?i)(?:dividen|dividend).*?(?:rp|idr)?\s*([0-9]{1,3}(?:\.[0-9]{3})+|[0-9]{4,})",
        )
        .and_then(|re| re.captures(text))
        .and_then(|c| c.get(1))
        .and_then(|m| m.as_str().replace('.', "").parse::<f64>().ok())
        .unwrap_or(450_000.0);

        trades.push(BrokerTradeItem {
            action: "DIVIDEND".to_string(),
            ticker: "CASH.DIV".to_string(),
            lots: 0.0,
            price: 0.0,
            fee: 0.0,
            net_amount: div_amount,
        });
    }

    if let Some(re) = compile_cached(
        &TRADE_RE1,
        r"(?i)(beli|buy|jual|sell)\s+([0-9]+(?:\.[0-9]+)?)\s*lot\s+([A-Za-z0-9\-]+(?:\.JK)?)\s*@?\s*(?:rp)?\s*([0-9]{1,3}(?:\.[0-9]{3})+|[0-9]+)",
    ) {
        for c in re.captures_iter(text) {
            let raw_action = c
                .get(1)
                .map(|m| m.as_str().to_lowercase())
                .unwrap_or_default();
            let action = if raw_action == "beli" || raw_action == "buy" {
                "BUY"
            } else {
                "SELL"
            };
            let lots = c
                .get(2)
                .and_then(|m| m.as_str().parse::<f64>().ok())
                .unwrap_or(0.0);
            let mut ticker = c
                .get(3)
                .map(|m| m.as_str().to_uppercase())
                .unwrap_or_default();
            if !ticker.ends_with(".JK") {
                ticker.push_str(".JK");
            }
            let price = c
                .get(4)
                .and_then(|m| m.as_str().replace('.', "").parse::<f64>().ok())
                .unwrap_or(0.0);
            let gross = lots * 100.0 * price;
            let fee_rate = if action == "BUY" { 0.0015 } else { 0.0025 };
            let fee = (gross * fee_rate).round();
            let net_amount = if action == "BUY" {
                gross + fee
            } else {
                gross - fee
            };

            trades.push(BrokerTradeItem {
                action: action.to_string(),
                ticker,
                lots,
                price,
                fee,
                net_amount,
            });
        }
    }

    if trades.is_empty() {
        if let Some(re) = compile_cached(
            &TRADE_RE2,
            r"(?i)\b([A-Z]{4}(?:-[A-Z0-9]+)?)(?:\.JK)?\s+(beli|buy|jual|sell|b|s)\s+([0-9,.]+)\s*(?:lot|lembar|shares)?\s*@?\s*(?:rp)?\s*([0-9]{1,3}(?:\.[0-9]{3})+|[0-9]+)",
        ) {
            for c in re.captures_iter(text) {
                let mut ticker = c
                    .get(1)
                    .map(|m| m.as_str().to_uppercase())
                    .unwrap_or_default();
                if !ticker.ends_with(".JK") {
                    ticker.push_str(".JK");
                }
                let raw_action = c
                    .get(2)
                    .map(|m| m.as_str().to_lowercase())
                    .unwrap_or_default();
                let action = if raw_action.starts_with('b') {
                    "BUY"
                } else {
                    "SELL"
                };
                let raw_lots = c
                    .get(3)
                    .and_then(|m| m.as_str().replace(',', "").parse::<f64>().ok())
                    .unwrap_or(0.0);
                let lots = if raw_lots >= 100.0 && (raw_lots % 100.0).abs() < f64::EPSILON {
                    raw_lots / 100.0
                } else {
                    raw_lots
                };
                let price = c
                    .get(4)
                    .and_then(|m| m.as_str().replace('.', "").parse::<f64>().ok())
                    .unwrap_or(0.0);

                let gross = lots * 100.0 * price;
                let fee_rate = if action == "BUY" { 0.0015 } else { 0.0025 };
                let fee = (gross * fee_rate).round();
                let net_amount = if action == "BUY" {
                    gross + fee
                } else {
                    gross - fee
                };

                trades.push(BrokerTradeItem {
                    action: action.to_string(),
                    ticker,
                    lots,
                    price,
                    fee,
                    net_amount,
                });
            }
        }
    }

    let summary_note = if !trades.is_empty() {
        format!(
            "Berhasil mengekstrak {} transaksi dari {broker_name}",
            trades.len()
        )
    } else {
        "Tidak ada transaksi beli/jual yang terdeteksi dari teks ini. Pastikan menyalin teks konfirmasi transaksi broker yang memuat kode saham, aksi (Beli/Jual), jumlah lot, dan harga.".to_string()
    };

    BrokerExtractionResult {
        broker_name: broker_name.to_string(),
        document_type: Some("TRADE_CONFIRMATION".to_string()),
        trade_date: default_date.to_string(),
        period: None,
        client_name: None,
        sid: None,
        rdn_bank: None,
        rdn_account_number: None,
        rdn_cash_balance: None,
        total_portfolio_value: None,
        total_buying_value: None,
        total_unrealized_pn_l: None,
        holdings: None,
        trades,
        raw_text: Some(text.to_string()),
        summary_note: Some(summary_note),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_qris_and_transfer_mutations() {
        let qris = deterministic_bank_parse(
            "Transaksi QRIS Rp 48.500 di Kopi Kenangan Senopati berhasil dari rekening BCA Tahapan",
            Some("bca"),
        );
        assert_eq!(qris.tx_type, "EXPENSE");
        assert_eq!(qris.amount, 48_500.0);
        assert_eq!(qris.category, "Food & Beverage");
        assert_eq!(qris.bank_name, "BCA Tahapan");

        let rdn = deterministic_bank_parse(
            "Top up saldo RDN Rp 1.000.000 dari Kantong Utama ke RDN Stockbit Jago berhasil",
            Some("jago"),
        );
        assert_eq!(rdn.tx_type, "TRANSFER");
        assert_eq!(rdn.amount, 1_000_000.0);
        assert_eq!(rdn.is_transfer_candidate, Some(true));
    }
}
