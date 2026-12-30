/** What each service sends back, for the output_schema that Telegraph requires. A field that could not be read is left out of the reply. */
type Kind = 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array';
export type Returns = Record<string, [Kind, string]>;

export const returns: Record<string, Returns> = {
  'crypto-price': { price_usd: ['number', 'Current price of one unit in US dollars.'], symbol: ['string', 'Ticker symbol of the asset.'] },
  currency: {
    converted_amount: ['number', 'The amount in the target currency.'], from_currency: ['string', 'Source currency code.'], to_currency: ['string', 'Target currency code.'],
    amount: ['number', 'The amount that was converted.'], rate: ['number', 'Units of the target currency for one unit of the source currency.'],
  },
  temperature: { temperature_c: ['number', 'Current air temperature in degrees Celsius.'], location: ['string', 'The place that was read.'], latitude: ['number', 'Latitude in degrees.'], longitude: ['number', 'Longitude in degrees.'] },
  cve: {
    cve_id: ['string', 'The CVE id.'], found: ['boolean', 'Whether the CVE is on record.'], cvss_score: ['number', 'CVSS base score, 0 to 10.'], cvss_version: ['string', 'CVSS version of the score.'],
    severity: ['string', 'Severity word for the score.'], vector: ['string', 'CVSS vector.'], scored_by: ['string', 'Who gave the score.'], cvss_v2_score: ['number', 'Older CVSS v2 score, when there is one.'],
    status: ['string', 'State of the record at NVD.'], published: ['string', 'Date it was published.'], description: ['string', 'What the flaw is.'], references: ['array', 'Links given in the record.'],
  },
  ssl: {
    certificate_valid: ['boolean', 'Whether the certificate is trusted, in date, not revoked and matches the host.'], host: ['string', 'Host that was checked.'], port: ['integer', 'Port that was checked.'],
    problem: ['string', 'Why the certificate is not valid.'], revocation: ['string', 'What the revocation list says.'], revoked_on: ['string', 'Date it was revoked.'], issuer: ['string', 'Who issued it.'], subject: ['string', 'Name it was issued to.'],
    valid_from: ['string', 'Start of validity, UTC.'], valid_to: ['string', 'End of validity, UTC.'], days_left: ['integer', 'Whole days until it expires.'], protocol: ['string', 'TLS version used.'],
    sha256_fingerprint: ['string', 'SHA-256 fingerprint.'], names: ['array', 'Host names it covers.'],
  },
  dns: {
    has_record: ['boolean', 'Whether any record of this type exists.'], name: ['string', 'Name that was looked up.'], record_type: ['string', 'Type that was looked up.'], records: ['array', 'The record values.'],
    ttl_seconds: ['integer', 'Seconds the answer may be cached.'], name_exists: ['boolean', 'Whether the name exists at all.'], dnssec_validated: ['boolean', 'Whether the resolver validated the answer with DNSSEC.'],
  },
  unemployment: {
    rate_pct: ['number', 'Unemployment rate, percent of the labour force.'], country: ['string', 'Country name.'], country_code: ['string', 'Three-letter country code.'], year: ['integer', 'Year of the figure.'],
    indicator: ['string', 'What the rate measures.'], series_code: ['string', 'World Bank indicator code.'],
  },
  wallet: {
    address: ['string', 'Address that was read.'], chain: ['string', 'Blockchain.'], balance: ['number', 'Balance in whole units of the token.'], token_symbol: ['string', 'Token or native coin.'], balance_exact: ['string', 'The balance with every digit.'],
    token_contract: ['string', 'Contract or mint of the token.'], token_accounts: ['integer', 'Solana token accounts added up.'], block: ['integer', 'Block the balance was read at.'], slot: ['integer', 'Solana slot the balance was read at.'],
    token: ['string', 'Token that could not be read.'], requested_chain: ['string', 'Blockchain asked for, when it is not covered.'],
  },
  transaction: {
    tx_hash: ['string', 'Transaction hash.'], status: ['string', 'confirmed, reverted or pending.'], from: ['string', 'Sender.'], to: ['string', 'Recipient or contract called.'], block_number: ['integer', 'Block, or slot on Solana.'], block_time: ['string', 'Time of the block, UTC.'],
    value_eth: ['number', 'Native coin sent.'], value_exact: ['string', 'Native coin sent, with every digit.'], amount_native: ['number', 'SOL moved on Solana.'], native_symbol: ['string', 'Symbol of the native coin.'], chain: ['string', 'Blockchain.'], fee_exact: ['string', 'Fee paid in the native coin.'],
    token_transfer_count: ['integer', 'How many token transfers it made.'], token_transfers: ['array', 'Up to ten of its token transfers.'], signer_sol_change: ['string', 'Change in the signer\'s SOL.'], token_balance_changes: ['array', 'Solana token balances that changed.'],
    requested_chain: ['string', 'Blockchain asked for, when it is not covered.'],
  },
  'token-supply': {
    total_supply: ['number', 'Total supply in whole tokens.'], token_symbol: ['string', 'Token symbol.'], chain: ['string', 'Blockchain.'], contract: ['string', 'Contract or mint.'], decimals: ['integer', 'Decimals of the token.'],
    total_supply_exact: ['string', 'The supply with every digit.'], circulating_supply: ['number', 'Circulating supply, where only a market figure exists.'], block: ['integer', 'Block it was read at.'], slot: ['integer', 'Solana slot it was read at.'],
    token: ['string', 'Token that could not be read.'],
  },
  sanctions: {
    name: ['string', 'Name that was screened.'], matched: ['boolean', 'Whether a listed party matches.'], match_score: ['number', 'Closeness of the best match, 0 to 1.'], lists: ['array', 'Lists with the best match.'], matches: ['array', 'The matching entries.'],
    owners: ['array', 'Owners given, and the lists they are on.'], listed_ownership_pct: ['object', 'Share held by listed owners, for each list.'], over_ownership_threshold: ['object', 'Whether that share reaches the 50% rule, for each list.'],
  },
  vendor: {
    vendor: ['string', 'Vendor name.'], vat_number: ['string', 'VAT number.'], valid: ['boolean', 'Whether the VAT number is registered.'], registered_name: ['string', 'Name on the VAT register.'], registered_address: ['string', 'Address on the VAT register.'],
    name_matches: ['boolean', 'Whether the given name fits the registered one.'], sanctions_possible_match: ['boolean', 'Whether the name resembles a listed party.'], company_register: ['object', 'What the company register says.'],
    sanctions_matches: ['array', 'Listed parties the name resembles.'],
  },
  forecast: {
    location: ['string', 'The place.'], when: ['string', 'Period covered, UTC.'], temp_max_c: ['number', 'Highest temperature, degrees Celsius.'], temp_min_c: ['number', 'Lowest temperature, degrees Celsius.'], precipitation_probability_pct: ['number', 'Chance of rain or snow, percent.'],
    condition: ['string', 'Main weather in words.'], precipitation_mm: ['number', 'Expected rain or melted snow in millimetres.'], max_wind_kmh: ['number', 'Strongest wind, km/h.'], max_gust_kmh: ['number', 'Strongest gust, km/h.'], window_hours: ['integer', 'Length of the period in hours.'],
    latitude: ['number', 'Latitude in degrees.'], longitude: ['number', 'Longitude in degrees.'], airport: ['object', 'Current report and forecast from the airport, when one was asked for.'],
  },
  'contract-audit': {
    described_faults: ['array', 'Faults the question describes, explained, when no contract was sent.'], requested_contract: ['string', 'Name asked for, when no such contract is known.'],
    highest_severity: ['string', 'Highest severity found: critical, high, medium, low or none.'], finding_counts: ['object', 'Number of findings at each severity.'], findings: ['array', 'Each finding with its line and reason.'], powers: ['array', 'What the owner can do, such as mint or freeze.'], controlled_by: ['array', 'Who holds those powers.'],
    contract: ['string', 'Contract address.'], chain: ['string', 'Blockchain.'], contract_name: ['string', 'Name in the verified source.'], contracts: ['array', 'Contracts found in the source given.'], compiler: ['string', 'Compiler version.'], solidity: ['string', 'Solidity version the source asks for.'],
    verified_source: ['boolean', 'Whether the source is published and verified.'], is_proxy: ['boolean', 'Whether it passes calls to another contract.'], implementation: ['string', 'Contract behind the proxy.'], ownership: ['string', 'State of the ownership.'], block: ['integer', 'Block it was read at.'],
    token: ['string', 'Solana mint.'], token_program: ['string', 'Solana token program.'], decimals: ['integer', 'Decimals of the token.'], mint_authority: ['string', 'Who can mint on Solana.'], freeze_authority: ['string', 'Who can freeze on Solana.'], slot: ['integer', 'Solana slot it was read at.'],
    checked_chains: ['array', 'Blockchains searched when no contract was found.'], implementations: ['array', 'Contracts behind a proxy with several parts.'], extensions: ['array', 'Solana token extensions in use.'], language: ['string', 'Language of the source given.'], bytecode: ['object', 'What the bytecode sent can run: opcodes, calls and functions.'], parts_checked: ['string', 'How much of a contract in several parts was read.'],
  },
  'email-security': {
    lookup_ok: ['boolean', 'Whether the domain exists and its DNS answered.'], domain: ['string', 'Domain that was checked.'], record_type: ['string', 'Record type that was read.'], records: ['array', 'The record values.'], dns_status: ['string', 'DNS status code.'],
    spoofing_protection: ['string', 'strong, partial, weak or none.'], spf: ['object', 'SPF record and what it means.'], dmarc: ['object', 'DMARC record and its policy.'], dkim: ['object', 'DKIM keys found under usual names.'],
  },
  'vuln-triage': {
    cve_id: ['string', 'The CVE id.'], cvss_base_score: ['number', 'CVSS base score, 0 to 10.'], cvss_version: ['string', 'CVSS version of the score.'], severity: ['string', 'Severity word for the score.'], vector: ['string', 'CVSS vector.'], priority: ['string', 'patch-now, soon or later.'],
    in_cisa_kev: ['boolean', 'Whether CISA lists it as exploited.'], cisa_kev: ['object', 'The CISA entry.'], epss: ['number', 'Chance of exploitation in the next 30 days, 0 to 1.'], epss_percentile: ['number', 'Share of CVEs with the same or a lower chance, 0 to 1.'], epss_date: ['string', 'Date of the EPSS figure.'],
    found: ['boolean', 'False when the CVE is not on record.'], ranking: ['array', 'Several CVEs in order of urgency.'],
  },
  validator: {
    effective_balance: ['integer', 'Effective balance in gwei.'], unit: ['string', 'Unit of effective_balance.'], validator_index: ['integer', 'Validator index.'], effective_balance_eth: ['number', 'Effective balance in ETH.'], balance_gwei: ['integer', 'Actual balance in gwei.'], status: ['string', 'State on the beacon chain.'],
    slashed: ['boolean', 'Whether it was slashed.'], active_since: ['string', 'Date it became active.'], exit_date: ['string', 'Date it left.'], public_key: ['string', 'Public key.'], recent_performance: ['object', 'Duties done in recent epochs.'], slot: ['integer', 'Slot it was read at.'], epoch: ['integer', 'Epoch it was read at.'],
    found: ['boolean', 'False when there is no such validator.'],
  },
  company: {
    legal_name: ['string', 'Registered legal name.'], registration_id: ['string', 'Number in the national register.'], active: ['boolean', 'Whether the company is active.'], jurisdiction: ['string', 'Country or state of registration.'], registered_address: ['string', 'Registered address.'], incorporated: ['string', 'Date it was founded.'],
    register_status: ['string', 'Status as the register words it.'], name_match: ['string', 'How well the name asked for fits.'], lei: ['string', 'Legal Entity Identifier.'], same_name_count: ['integer', 'Other companies with the same name.'],
    legal_name_original: ['string', 'Legal name in its own script.'], former_name: ['string', 'Earlier name, when the search matched it.'], ended: ['string', 'Date the company ended.'], found: ['boolean', 'False when no such company was found.'],
    other_close_names: ['array', 'Other companies with a close name.'], registered_elsewhere: ['array', 'Companies of the same name in other countries.'], similar: ['array', 'Similar names, when none fits exactly.'],
  },
  invoice: {
    reconciled: ['boolean', 'Whether the invoice and the ledger agree.'], discrepancy: ['number', 'Size of the difference.'], explanation: ['string', 'What agrees and what does not.'], invoice_ref: ['string', 'Invoice number.'], invoice_amount: ['number', 'Amount on the invoice.'], ledger_amount: ['number', 'Amount in the ledger.'],
    currency: ['string', 'Currency of both.'], invoice_currency: ['string', 'Currency of the invoice, when they differ.'], ledger_currency: ['string', 'Currency of the ledger, when they differ.'], paid: ['number', 'Amount already paid.'], outstanding: ['number', 'Amount still owed.'],
    mismatched_invoices: ['array', 'Invoices that differ.'], mismatched_lines: ['array', 'Lines that differ.'],
    invoice_errors: ['array', 'Sums on the invoice that are wrong.'], status: ['string', 'Set to insufficient information when the figures are missing.'],
  },
  'purchase-order': {
    po_number: ['string', 'Purchase order number.'], verified: ['boolean', 'Whether the order exists and fits what was given.'], status: ['string', 'State of the order.'], amount: ['number', 'Value of the order.'], vendor: ['string', 'Supplier.'], currency: ['string', 'Currency of the amount.'], buyer: ['string', 'Who placed it.'],
    order_date: ['string', 'Date it was placed.'], end_date: ['string', 'Date it ends.'], description: ['string', 'What was ordered.'], mismatches: ['array', 'Details that do not fit.'], within_limit: ['boolean', 'Whether the amount asked about is covered.'],
  },
  'task-boss': {
    result: ['string', 'The finished output.'], status: ['string', 'completed, partially_completed or failed.'], steps: ['array', 'What was done, in order.'], brief: ['string', 'The outcome in at most 80 characters.'], checklist: ['array', 'Each thing the output needs, with its value and source.'], missing: ['array', 'Items that were not met.'],
  },
  'task-check': { verdict: ['string', 'satisfies, partially_satisfies or fails.'], score: ['number', 'Score from 0 to 10.'], reason: ['string', 'Why.'], requirements: ['array', 'Each requirement with its evidence.'] },
};

/** Fields every reply can carry. */
const COMMON: Returns = {
  answer: ['string', 'The answer in one or two plain sentences.'], as_of: ['string', 'Time the facts are from, UTC.'], sources: ['array', 'Each source with its address and the time it was read.'],
  checks: ['object', 'Second sources and other cross-checks.'], limits: ['array', 'What this answer does not cover.'],
};
export const allReturns = (id: string): Returns => ({ ...returns[id], ...COMMON });

/** Fields of a reply that were not declared, or have another type. */
export function undeclared(id: string, body: Record<string, unknown>): string[] {
  const known = allReturns(id);
  const fits = (kind: Kind, v: unknown) => (kind === 'array' ? Array.isArray(v) : kind === 'integer' ? Number.isInteger(v) : kind === 'object' ? typeof v === 'object' && v !== null && !Array.isArray(v) : typeof v === kind);
  return Object.entries(body).filter(([k, v]) => !known[k] || !fits(known[k][0], v)).map(([k]) => k);
}
