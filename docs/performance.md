# Performance

Lighthouse 13.9.1, mobile, production build on my PC with 60 days of sample data, 23 December 2026.

| Category or metric       | Result      |
| ------------------------ | ----------- |
| Accessibility            | 100         |
| Best Practices           | 100         |
| SEO                      | 100         |
| Performance              | 60, 89, 100 |
| Largest Contentful Paint | 1.1 s       |
| Cumulative Layout Shift  | 0           |
| Total size               | 106 KiB     |

Performance is three separate runs. The PC was low on memory and the low scores came from blocking time, which ranged from 20 ms to 10 s. In the run I broke down, the page's own script took 11 ms. Measure again on the deployed site before quoting a number.

axe-core found no violations on the status page (light and dark, table open), the page before the first check, or the 404 page.
