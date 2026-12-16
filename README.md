# Student Budget Tracker

**CMPS480 Fall 2026 – Final Group Project - Point Park University**


## Project Overview

Student Budget Tracker is a web-based application designed to help students
manage their personal finances. The application allows users to track their
income and expenses, manage monthly budgets, create savings goals and review
their financial activity.

Our main goal is to make financial management easier for students by providing
simple tools that help them track, plan and save money.

The application supports a two-year period from January 2026 to December 2027,
allowing users to manage their current finances and plan ahead.

## Application Features

### Login and Registration

- Create and log in to a personal account.
- Validate user information and password requirements.
- Restrict access to protected pages.
- Manage user sessions and logout functionality.

### Dashboard

- View monthly income, expenses and remaining balance.
- Add and delete individual transactions.
- Repeat transactions across multiple months.
- Filter and review transaction history.
- Clear transaction history for the selected month.
- Automatically update financial totals after changes.

### What-If Financial Planner

- Preview potential income and expenses.
- Review how a potential transaction affects the monthly balance.
- Confirm and add planned transactions to the Dashboard.
- Plan ahead before making financial decisions.

### Monthly Budget

- Create and update a monthly budget.
- View monthly spending and remaining budget.
- Monitor spending throughout the selected month.
- Update financial values after adding or deleting transactions.

### Savings Goals

- Create savings goals with target amounts and dates.
- Track saved amounts, remaining amounts and progress.
- Review recommended contributions to reach financial goals.

### Analytics

- View monthly and yearly financial analysis.
- Compare income, expenses and remaining balance.
- Review spending categories through charts.
- Track financial activity throughout the two-year period.

### Profile

- View personal account information.
- Customize display name, bio and avatar color.
- Manage financial preferences.
- Review personalized financial insights.
- Compare monthly income and expenses.
- Enable or disable spending caution notifications.
- Select spending warning thresholds of 70%, 80% or 90% of monthly income.
- Receive critical warnings when expenses exceed income.

## Technologies Used

- **Frontend:** HTML, CSS and JavaScript.
- **Backend:** Node.js and Express.
- **Database:** MySQL.
- **Security:** Password hashing, session management and input validation.
- **Version Control:** Git and GitHub.
- **Deployment:** Point Park University FreeBSD Jail.

## System Architecture

The application consists of three main components: frontend, backend
and database.

The frontend allows users to interact with the application and sends API
requests to the backend. The backend validates requests, communicates with
the database and returns the requested information to the frontend.

The database stores user accounts, transactions, monthly budgets,
savings goals and personal preferences.

```mermaid
flowchart LR
    A[Frontend - HTML, CSS, JavaScript]
    B[Backend - Node.js and Express]
    C[(MySQL Database)]

    A <-->|API Requests and Responses| B
    B <-->|Database Queries| C
```

## Security

Throughout the development of the application, several security improvements
were implemented to protect user information.

- Password hashing using bcrypt.
- Minimum password requirement of 12 characters.
- Session-based authentication.
- Frontend and backend input validation.
- Parameterized SQL queries.
- Restricted access to protected pages and backend files.
- Account isolation to protect personal financial information.
- Database credentials stored outside the repository.

Further security improvements, including HTTPS, could be implemented
in future versions of the application.

## Installation and Setup

### Clone the repository

```bash
git clone https://github.com/M-ower/CMPS480-Student-Budget.git
cd CMPS480-Student-Budget
```

### Install dependencies

```bash
npm install
```

### Database configuration

Create a `.studentbudget-db.env` file in your home directory with
the required database information.

```env
DB_HOST=your_database_host
DB_USER=your_database_username
DB_PASSWORD=your_database_password
DB_NAME=your_database_name
SESSION_SECRET=your_session_secret
```

The database must contain the required tables and transaction categories
before running the application.

Database credentials should not be uploaded to GitHub.

### Test database connection

```bash
node --env-file="$HOME/.studentbudget-db.env" test-db.js
```

### Start the application

```bash
node --env-file="$HOME/.studentbudget-db.env" server.js
```

Open the application in your browser:

```text
http://localhost:3000
```

## Deployment

The application is deployed through the university Jail.

During development, we used two environments to allow us to continue
developing and testing features without affecting the main application.

- Production environment: Port 3000.
- Development environment: Port 3001.

University network access or VPN may be required to access
the deployed application.

## Development and Customer Feedback

Throughout the semester, we continued improving the application based
on customer feedback, testing and issues we encountered during development.

Some of our main improvements included:

- Extending financial tracking to a two-year period.
- Adding recurring transactions and individual transaction deletion.
- Improving the What-If Financial Planner.
- Improving monthly budgeting and savings goals.
- Improving monthly and yearly financial analysis.
- Adding customizable spending notifications and profile preferences.
- Improving security, styling and overall user experience.

## Testing

Each team member was responsible for testing their assigned pages.
We also tested the application as a group to make sure all pages
worked together and financial values remained consistent.

Testing included:

- Successful and unsuccessful login attempts.
- Registration, logout and protected page access.
- Adding, repeating and deleting transactions.
- Transaction validation and financial calculations.
- Monthly budget and savings goal functionality.
- Monthly and yearly analytics.
- Profile customization and financial preferences.
- Spending notifications at all available thresholds.
- Database connectivity and application deployment.

## Team Members and Contributions

### John

- Login and Registration.
- Authentication and security.
- Dashboard and transaction management.
- What-If Financial Planner.
- Application integration and testing.

### Ghaith

- Monthly Budget.
- Savings Goals.
- Budget and savings calculations.
- Goal progress tracking and testing.

### Aki

- Analytics.
- Monthly and yearly financial analysis.
- Financial calculations and chart generation.
- Data consistency and testing.

### Alex

- Profile page.
- Account information and customization.
- Financial preferences and insights.
- Spending notifications and logout.
- Profile functionality and testing.

All team members contributed to the development, testing,
documentation and final presentation of the application.

## Future Improvements

Some potential improvements that could be implemented in the future include:

- Editing existing transactions.
- Exporting financial data.
- Custom transaction categories.
- Additional financial insights and customization.
- Account deletion functionality.
- Extending the supported financial tracking period.
- Further security improvements, including HTTPS.

## Conclusion

Throughout the semester, our team successfully developed a working
financial management application that allows students to track their
finances, manage budgets, create savings goals and plan ahead.

This project allowed us to gain experience with frontend and backend
development, database management, security, deployment and working
together as a team.

Our main goal was to create a simple and useful application that helps
students develop better financial habits and make better financial decisions.

## Project Documentation

The final project documentation is available below:

- [Business Model Canvas](./docs/Business-Model-Canvas)
- [Final Presentation](./docs/Final-Presentation)
- [Prototype Improvements](./docs/Prototype-Improvements)
- [Use Cases](./docs/Use-Cases)
