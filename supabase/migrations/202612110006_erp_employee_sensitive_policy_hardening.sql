-- Sensitive employee records must never be exposed by payroll-read permission.
-- Payroll access will be implemented against dedicated payroll tables/views.
drop policy if exists employee_sensitive_payroll_read on public.erp_employee_sensitive;

comment on table public.erp_employee_sensitive is
  'Restricted personal employee data. Access requires hr.manage; payroll-read access must use dedicated payroll data, not this table.';
