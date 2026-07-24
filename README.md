# Gator - Blog / RSS Aggregator CLI

Gator is a command-line interface (CLI) tool written in TypeScript and Node.js for real-time RSS feed aggregation. It stores feeds, users, and posts in a PostgreSQL database using Drizzle ORM.

---

## Prerequisites

Before running this program, make sure you have the following installed on your machine:

* [Node.js](https://nodejs.org/) (v18 or higher)
* [npm](https://www.npmjs.com/)
* [PostgreSQL](https://www.postgresql.org/) running locally or in the cloud

---

## Setup & Configuration

1. **Clone the repository:**
   ```bash
   git clone https://github.com/iangmartins/blog-aggregator-ts
   cd blog-aggregator-ts
   ```

2. **Install dependencies**
    ```bash
    npm install
    ```

3. **Set up the Database:**
    Ensure PostgreSQL is running and create a database for the project.

    Run Drizzle migrations to set up the schema tables:
    ```bash
    npx drizzle-kit generate
    npx drizzle-kit migrate
    ```

4. **Configuration File (.gatorconfig.json):**
    The application uses a configuration file in your user's home directory to store the database connection string and active logged-in user.

    Example structure for .gatorconfig.json located at ~/.gatorconfig.json:
    ```json
    {
      "db_url": "postgres://postgres:your_password@localhost:5432/gator",
      "current_user_name": ""
    }
    ```

## Usage & Available Commands

You can run the program using npm run start -- <command> [args].

* Authentication & Users

    * Register a new user:
        ```bash
        npm run start register <username>
        ```

    * Log in as a user:
        ```bash
        npm run start login <username>
        ```

    * List all users:
        ```bash
        npm run start users
        ```

* Feed Management

    * Add a new RSS feed:
        ```bash
        npm run start addfeed <feed_name> <feed_url>
        ```

    * List all available feeds:
        ```bash
        npm run start feeds
        ```

    * Follow / Unfollow a feed:
        ```bash
        npm run start follow <feed_url>
        npm run start unfollow <feed_url>
        ```

* Aggregator & Browsing Posts

    * Start the continuous aggregator loop:
        Runs indefinitely, continuously fetching feed updates. Press Ctrl + C to stop.
        ```bash
        npm run start agg 1m
        ```

    * Browse latest saved posts:
        Displays the most recent posts from the feeds you follow (default limit is 2).
        ```bash
        npm run start browse
        npm run start browse 5
        ```