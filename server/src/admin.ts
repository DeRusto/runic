import { isValidPassword, PASSWORD_RULE } from "@runic/shared";
import { cutOff, resetPassword, restore, setAdmin } from "./accounts.ts";
import { openDatabase } from "./db.ts";

const USAGE =
  "usage: admin reset-password <username> <new password> | admin cut-off|restore|grant|revoke <username>";

/** The commands that take a username alone. */
const ACCOUNT_COMMANDS: Record<string, (username: string) => boolean> = {
  "cut-off": cutOff,
  restore,
  grant: (username) => setAdmin(username, true),
  revoke: (username) => setAdmin(username, false),
};

const [command, username, password] = process.argv.slice(2);
const database = await openDatabase();
let found: boolean;
if (command === "reset-password" && username && password) {
  if (!isValidPassword(password)) throw new Error(PASSWORD_RULE);
  found = await resetPassword(username, password);
} else if (command && Object.hasOwn(ACCOUNT_COMMANDS, command) && username) {
  found = ACCOUNT_COMMANDS[command]!(username);
} else {
  throw new Error(USAGE);
}
await database.shutdown();
if (!found) throw new Error(`No account named ${username}`);
console.log(`${command}: done for ${username}`);
