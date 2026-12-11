# Enterprise ERP — Expanded Business Scope

## Product intent
Build an original Arabic-first, RTL, responsive ERP platform for one corporate group operating multiple legal companies, branches, warehouses, and strategic partnerships. This is a purpose-built product; do not copy proprietary layouts, names, workflows, assets, or source code from other ERP products.

## Existing technical baseline
- Next.js App Router, TypeScript, React.
- Supabase PostgreSQL and Auth; enforce authorization with database RLS and server-side checks.
- Arabic RTL first, responsive web and installable PWA.
- Multi-company, multi-branch, multi-site architecture.
- Preserve the existing `feature/erp-foundation` branch and existing warehouse/operations foundation.
- Never expose service-role credentials in browser code.

## Organization and partnership model
- Group / parent organization.
- Legal companies and subsidiaries.
- Strategic partners with explicit relationship type, ownership/share percentage where applicable, effective dates, contract references, and visibility boundaries.
- Branches, sites, departments, cost centers, warehouses.
- Users may hold different roles in multiple companies/branches.
- Partner access is explicitly granted per company, branch, module, record class, and action; partners must not see another partner's or company's confidential records by default.
- Consolidated group reporting must preserve source company, branch, currency, and elimination/audit trace.

## Functional domains
1. Executive office and governance: group overview, approvals, delegated authority, policies, decisions, board/management notices.
2. Organization and access: companies, partnerships, branches, departments, positions, users, roles, permissions, invitation lifecycle.
3. Inventory and warehouses: item catalog, categories, units/conversions, batches/lots, expiry where relevant, warehouses/bins, receipts, issues, transfers, reservations, returns, stock ledger, reorder alerts, valuation.
4. Purchasing and suppliers: requisitions, RFQs/quotations, comparison, purchase orders, receiving, supplier invoices, returns, supplier statements, contracts, supplier portal.
5. Sales and customers: quotations, orders, delivery notes, invoices, returns, receipts, customer statements, pricing, credit limits, contracts, customer portal.
6. Finance and accounting: chart of accounts, journals, general ledger, accounts payable/receivable, cash/bank, expenses, fixed assets, depreciation, budgets, cost centers, tax configuration, period closing, financial statements, multi-currency and exchange rates.
7. Human resources: employee files, organization chart, contracts, attendance, shifts, leave, overtime, payroll inputs and payslips, advances, deductions, performance, training, disciplinary records with restricted access.
8. Stocktaking and controls: rolling/cycle counts, monthly counts, half-year counts, annual counts, blind counts, count teams, freeze/cutoff policy, variance review, approvals, posted adjustment vouchers, reconciliation and audit trail.
9. Fleet, transport and operations: vehicles, drivers, trips, fuel, maintenance, licenses, operating shifts, trip costing and attendance integration.
10. Production and quality (configurable): BOMs, production orders, consumption, output, scrap, inspections, nonconformance and traceability.
11. Assets and maintenance: asset register, custody, maintenance plans, work orders, warranties and disposal.
12. Documents and contracts: secure attachments, versioning, expiry reminders, retention rules and access controls.
13. Communications: company-owner announcements, department notices, employee messages, supplier bulletins, acknowledgements/read receipts, attachments, audience targeting, scheduled publishing, expiry and archive.
14. Reports and analytics: live operational dashboards, drill-down from KPI to source transaction, scheduled reports, exports to PDF/XLSX/CSV, filters by company/branch/partner/period.
15. Administration and audit: settings, approval matrices, numbering sequences, integration settings, audit events, security events, backups and retention.

## Owner announcement and messaging rules
- Authorized owner/group administrators can publish announcements to all employees, selected companies/branches/departments, selected roles, all approved suppliers, or selected suppliers.
- Employee-only and supplier-only messages are distinct audience types; never expose internal employee discussions to suppliers.
- Supplier portal users see only supplier-directed notices and their own procurement/sales documents.
- Department channels are private to members and authorized managers.
- Support draft, preview, publish, schedule, pin, archive, attachment scanning, acknowledgement requirement, read receipts, and publication audit history.
- Messages must display author, company/group identity, audience, publication time, and priority.
- No public anonymous posting.

## Transaction and inventory integrity
- Stock on hand is derived from posted stock-ledger entries; do not directly edit balances.
- Draft documents do not change balances. Posting is an atomic database transaction.
- A posted receipt increases stock; a posted issue decreases stock; a posted transfer decreases source and increases destination atomically.
- Prevent negative stock by default; allow only configured, authorized, audited exceptions.
- Posted documents cannot be hard-deleted; reverse them with linked reversal documents.
- Idempotency keys and unique document numbering prevent duplicate posting.
- Every transaction stores company_id, branch_id, location/warehouse, creator, approver, timestamps, source document, and audit metadata.
- Financial journal entries are generated from approved business events using configurable posting rules; every journal must balance.
- Separate document lifecycle: draft -> submitted -> approved/rejected -> posted -> reversed/closed as appropriate.
- Enforce period locks and approval limits.

## Stocktaking schedules
- Monthly, half-yearly, and annual count plans, plus ad-hoc/cycle counts.
- Create a count snapshot at a defined cutoff; define whether movements are frozen or separately tracked during counting.
- Count by warehouse, location, category, item, batch, or full scope.
- Support blind count, first count, recount, variance reason, supervisor review, finance review when valuation impact applies, and final approval.
- Only an approved count posts a stock adjustment; retain book quantity, counted quantity, variance, valuation impact, approvers, and evidence.
- Provide count completion, variance, unresolved discrepancies, and reconciliation dashboards.

## Dashboards and interaction
- Group dashboard with company/branch/partner filters and permission-aware consolidated totals.
- Department dashboards show only the department's operational KPIs.
- KPI cards, trend charts, alerts, pending approvals, recent transactions, and exception queues.
- Drill down from each KPI to the exact source documents and ledger entries.
- Real-time updates where useful, with clear timestamps and refresh/error states.
- No fabricated demo figures in production views; clearly label seed/demo data.

## Security and compliance
- Least-privilege role and record-level authorization.
- RLS on every tenant-owned table, plus server-side authorization.
- Supplier and partner portals are isolated from internal data.
- MFA-ready authentication, secure sessions, rate limiting, input validation, file access controls.
- Immutable audit trail for approvals, postings, permission changes, payroll, and financial actions.
- Sensitive HR and payroll fields have separate permissions.
- Backups, restore drills, retention policy, and export logging.
- Never store passwords, secrets, or service-role keys in application tables or client bundles.

## Delivery sequence
A. Discovery and data model: confirm legal entities, partner boundaries, departments, currencies, tax rules, approval matrix, and numbering.
B. Foundation hardening: identity, company/branch/department hierarchy, role/permission matrix, partner/supplier portal boundaries, audit log.
C. Master data and inventory ledger: items, units, warehouses, receipts, issues, transfers, balances, alerts.
D. Stocktaking: monthly, half-yearly, annual, variance and approved adjustments.
E. Procurement and sales: end-to-end document workflows and supplier/customer portals.
F. Accounting: chart of accounts, posting rules, journals, ledgers, reconciliation, financial reports.
G. HR and payroll: employee records, attendance, leave, shifts, payroll with restricted access.
H. Fleet, operations, production, quality, assets and maintenance.
I. Messaging, executive announcements, dashboards and reporting.
J. QA, security review, migration rehearsal, backup/restore test, pilot company, then staged rollout.

## Definition of done for each module
- Complete create/read/update workflows with validation and permission checks.
- Database schema, migrations, indexes, RLS policies, and server-side authorization.
- Approval lifecycle and audit history for consequential actions.
- Tests for success, invalid input, unauthorized access, cross-company leakage, duplicate submission, concurrency, and reversal.
- Responsive Arabic RTL UX with loading, empty, success, and error states.
- Reports reconcile to source transactions.
- Document what was tested; never claim production-ready or deployed without verification.
