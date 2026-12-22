# Local database

Run this once in MySQL Workbench, with your own password in place of `change-me`:

```sql
CREATE DATABASE site_status;
CREATE DATABASE site_status_test;
CREATE USER 'site_status'@'localhost' IDENTIFIED BY 'change-me';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES ON site_status.* TO 'site_status'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES ON site_status_test.* TO 'site_status'@'localhost';
```

`npm run dev` creates the tables.
