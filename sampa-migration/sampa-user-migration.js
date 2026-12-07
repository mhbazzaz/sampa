// ||||||||||||||||||||||||||||||||||||   AMNIAT   ||||||||||||||||||||||||||||||||||||
// const ExcelJS = require("exceljs");
// const axios = require("axios");
// const fs = require("fs");
// const path = require("path");
// const https = require("https");

// ((USER_INFO_SERVICE_INTERNAL_TOKEN =
//   "Basic aHJtc2FwaXNvYzpJcHNlY0BtaXNAMjAxOA=="),
//   (USER_INFO_SERVICE_URL = "https://hrmsapi.iranet.net"));
// const ISC_ORGANIZATION_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
// const ADMIN_IDP_TOKEN =
//   "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI4NDE1YTY1Yy1iZjRlLTRjMzItYmFlNy01YTYzMTg2NDUxOWQiLCJpYXQiOjE3OTM1MzAyMDksImV4cCI6MTc5NjEyMjIwOX0.2FJKggqXdQQs7i6QYFeVMdsdOQImM4HH0TKYczC1inc";
// const EXCEL_FILE = "./person-amniat.xlsx";
// const UNMATCHED_CODES_FILE = path.join(__dirname, "unmatchedCodes.txt");

// const IMPERSONATE_API_URL =
//   "https://api-staging.secuscope.iranet.net/resource/idp/api/v1/users/impersonate/data-migration";

// const httpsAgent = new https.Agent({
//   rejectUnauthorized: false,
// });

// // ========================================
// // Helper: extract a clean string from an ExcelJS cell value
// // Handles: plain string/number, richText, hyperlink, formula
// // ========================================
// function getCellValue(cell) {
//   if (!cell) return "";

//   const value = cell.value;

//   if (value === null || value === undefined) return "";

//   // Plain primitive
//   if (
//     typeof value === "string" ||
//     typeof value === "number" ||
//     typeof value === "boolean"
//   ) {
//     return String(value);
//   }

//   if (typeof value === "object") {
//     // Rich text
//     if (Array.isArray(value.richText)) {
//       return value.richText.map((rt) => rt.text || "").join("");
//     }

//     // Formula result
//     if (value.result !== undefined && value.result !== null) {
//       return String(value.result);
//     }

//     // Hyperlink (ExcelJS shape: { text, hyperlink })
//     if (value.text !== undefined && value.text !== null) {
//       return String(value.text);
//     }

//     // Fallback for weird objects
//     if (value.hyperlink !== undefined) {
//       return String(value.hyperlink);
//     }
//   }

//   return String(value);
// }

// // ========================================
// // Helper: extract a clean username from an email cell
// // Handles "user@domain.com", "mailto:user@domain.com", and object shapes
// // ========================================
// function extractUsernameFromEmail(rawEmail) {
//   if (!rawEmail) return "";

//   let email = String(rawEmail).trim();

//   // Strip mailto: prefix if present
//   email = email.replace(/^mailto:/i, "").trim();

//   const atIndex = email.indexOf("@");
//   if (atIndex === -1) return "";

//   let username = email.slice(0, atIndex).trim();

//   // Handle "Name <user" style
//   const lastSpace = username.lastIndexOf(" ");
//   if (lastSpace !== -1) {
//     username = username.slice(lastSpace + 1).trim();
//   }

//   // Strip any leftover <> characters
//   username = username.replace(/[<>]/g, "").trim();

//   return username;
// }

// // ========================================
// // Helper: normalize a code for comparison
// // ========================================
// function normalizeCode(v) {
//   return String(v)
//     .replace(/[\u200B-\u200D\uFEFF]/g, "") // zero-width + BOM
//     .replace(/\u00A0/g, "") // non-breaking space
//     .trim();
// }

// // ========================================
// // Impersonate API call
// // ========================================
// async function impersonateUser(username, isEnable, firstName, lastName) {
//   if (
//     typeof username !== "string" ||
//     !username.trim() ||
//     username === "[object Object]"
//   ) {
//     console.error(`✗ Invalid username (skipped):`, username);
//     return false;
//   }

//   try {
//     console.log(
//       `${isEnable ? "Enabling" : "Disabling"} impersonation for: ${username} (${firstName} ${lastName})`,
//     );

//     const response = await axios.post(
//       IMPERSONATE_API_URL,
//       {
//         isEnable,
//         username: username.toLowerCase(),
//         firstName,
//         lastName,
//       },
//       {
//         headers: {
//           Cookie: `admin_access_token=${ADMIN_IDP_TOKEN}`,
//           "Content-Type": "application/json",
//         },
//         httpsAgent,
//       },
//     );

//     console.log(
//       `✓ ${username} - isEnable: ${isEnable} - Status: ${response.status}`,
//     );

//     return true;
//   } catch (error) {
//     console.error(`✗ ${username} - isEnable: ${isEnable} - Failed`);

//     if (error.response) {
//       console.error("Status:", error.response.status);
//       console.error("Response:", error.response.data);
//     } else {
//       console.error(error.message);
//     }

//     return false;
//   }
// }

// async function main() {
//   console.log("Calling employees API...");

//   const response = await axios.get(
//     `${USER_INFO_SERVICE_URL}/api/v1/GetAllEmployees/${ISC_ORGANIZATION_ID}/true?JustActiveEmployee=true`,
//     {
//       headers: {
//         Authorization: USER_INFO_SERVICE_INTERNAL_TOKEN,
//       },
//     },
//   );

//   const employees = response.data;
//   console.log(`API returned ${employees.length} employees`);

//   const employeesByPersonnelCode = new Map();
//   for (const employee of employees) {
//     if (
//       employee.PersonnelCode !== null &&
//       employee.PersonnelCode !== undefined
//     ) {
//       const personnelCode = String(employee.PersonnelCode).trim();
//       employeesByPersonnelCode.set(personnelCode, employee);
//     }
//   }

//   console.log(
//     `Created employee lookup map with ${employeesByPersonnelCode.size} entries`,
//   );

//   // ========================================
//   // 3. Read Excel file
//   // ========================================

//   console.log(`Reading Excel file: ${EXCEL_FILE}`);

//   const workbook = new ExcelJS.Workbook();
//   await workbook.xlsx.readFile(EXCEL_FILE);

//   const worksheet = workbook.worksheets[0];
//   console.log(`Processing worksheet: ${worksheet.name}`);

//   // ========================================
//   // DEBUG: dump Excel headers (optional — can remove later)
//   // ========================================
//   console.log("");
//   console.log("========================================");
//   console.log("DEBUG: EXCEL HEADERS");
//   console.log("========================================");

//   const headerRow = worksheet.getRow(1);
//   headerRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
//     console.log(`Column ${colNumber}: "${getCellValue(cell)}"`);
//   });

//   // ========================================
//   // 4. Create unique PersonCode Set + map FullName
//   //    Columns: 1=Id, 2=FullName, 3=RequesterEmail, 4=PersonCode
//   // ========================================

//   const personCodes = new Set();
//   const requesterEmailsByPersonCode = new Map();
//   const namesByPersonCode = new Map();

//   worksheet.eachRow((row, rowNumber) => {
//     if (rowNumber === 1) {
//       return; // skip header
//     }

//     const personCode = getCellValue(row.getCell(4)).trim(); // Column 4 = PersonCode
//     const fullName = getCellValue(row.getCell(2)).trim(); // Column 2 = FullName
//     const requesterEmail = getCellValue(row.getCell(3)).trim(); // Column 3 = RequesterEmail

//     if (personCode === "") {
//       return;
//     }

//     personCodes.add(personCode);

//     // ---- Parse FullName ----
//     if (fullName !== "") {
//       const parts = fullName.split(/\s+/);
//       const firstName = parts[0] || "";
//       const lastName = parts.slice(1).join(" ") || "";

//       namesByPersonCode.set(personCode, { firstName, lastName });
//     }

//     // ---- Store RequesterEmail ----
//     if (requesterEmail !== "") {
//       const normalizedEmail = requesterEmail.replace(/^mailto:/i, "").trim();
//       requesterEmailsByPersonCode.set(personCode, normalizedEmail);
//     }
//   });

//   console.log("");
//   console.log(`Found ${personCodes.size} unique PersonCodes`);

//   // ========================================
//   // 5. Match PersonCodes with employees
//   // ========================================

//   const adUserNames = new Set();
//   const unmatchedPersonCodes = new Set();
//   const matchDiagnostics = [];

//   const normalizedApiMap = new Map();
//   for (const [code, employee] of employeesByPersonnelCode) {
//     normalizedApiMap.set(normalizeCode(code), employee);
//   }

//   for (const personCode of personCodes) {
//     const rawEmployee = employeesByPersonnelCode.get(personCode);
//     const normalizedEmployee = normalizedApiMap.get(normalizeCode(personCode));
//     const employee = rawEmployee || normalizedEmployee;

//     if (employee) {
//       if (employee.ADUserName) {
//         adUserNames.add(String(employee.ADUserName).trim());
//       } else {
//         matchDiagnostics.push({
//           personCode,
//           reason: "Employee matched but has NO ADUserName",
//         });
//       }
//     } else {
//       unmatchedPersonCodes.add(personCode);
//       matchDiagnostics.push({
//         personCode,
//         reason: "No matching PersonnelCode found in API response",
//       });
//     }
//   }

//   console.log(`Matched (with ADUserName): ${adUserNames.size}`);
//   console.log(`Unmatched PersonCodes:     ${unmatchedPersonCodes.size}`);

//   if (matchDiagnostics.length > 0) {
//     console.log("");
//     console.log("First 10 unmatched/matched-without-username entries:");
//     matchDiagnostics.slice(0, 10).forEach((d, i) => {
//       console.log(`  [${i + 1}] PersonCode="${d.personCode}" | ${d.reason}`);
//     });
//     if (matchDiagnostics.length > 10) {
//       console.log(`  ... and ${matchDiagnostics.length - 10} more.`);
//     }
//   }

//   // ========================================
//   // 6. Remove "iranet\\" from usernames (keep names)
//   // ========================================

//   const cleanUserNamesMap = new Map(); // username -> { firstName, lastName }

//   for (const personCode of personCodes) {
//     const employee = employeesByPersonnelCode.get(personCode);
//     if (!employee || !employee.ADUserName) continue;

//     const adUserName = String(employee.ADUserName).trim();
//     const cleanUserName = adUserName.replace(/^iranet\\+/i, "").trim();

//     if (!cleanUserName) continue;

//     const names = namesByPersonCode.get(personCode) || {
//       firstName: "",
//       lastName: "",
//     };

//     cleanUserNamesMap.set(cleanUserName, names);
//   }

//   // ========================================
//   // 7. Get emails for unmatched PersonCodes
//   // ========================================

//   const unmatchedUserNames = new Set();
//   const unmatchedNamesByUsername = new Map(); // username -> { firstName, lastName }

//   for (const personCode of unmatchedPersonCodes) {
//     const requesterEmail = requesterEmailsByPersonCode.get(personCode);

//     if (!requesterEmail) {
//       console.warn(`⚠ No RequesterEmail found for PersonCode: ${personCode}`);
//       continue;
//     }

//     const username = extractUsernameFromEmail(requesterEmail);

//     if (username && username !== "[object Object]") {
//       unmatchedUserNames.add(username);

//       // ---- NEW: attach the name from Excel ----
//       const names = namesByPersonCode.get(personCode);
//       if (names) {
//         unmatchedNamesByUsername.set(username, names);
//       }
//     } else {
//       console.warn(
//         `⚠ Invalid username derived for PersonCode: ${personCode} -> "${requesterEmail}"`,
//       );
//     }
//   }

//   // ========================================
//   // 8. Convert Sets to Arrays
//   // ========================================

//   const uniquePersonCodes = [...personCodes];
//   const uniqueADUserNames = [...adUserNames];
//   const uniqueCleanUserNames = [...cleanUserNamesMap.keys()];
//   const unmatchedCodes = [...unmatchedPersonCodes];
//   const uniqueUnmatchedUserNames = [...unmatchedUserNames];

//   // ========================================
//   // 9. Write unmatched codes to TXT
//   // ========================================

//   const timestamp = new Date().toISOString();

//   const txtContent = [
//     "========================================",
//     "Unmatched PersonCodes",
//     "========================================",
//     `Generated: ${timestamp}`,
//     `Total unmatched codes: ${unmatchedCodes.length}`,
//     "",
//     ...unmatchedCodes.map((code, index) => {
//       const email = requesterEmailsByPersonCode.get(code) || "N/A";
//       const username = extractUsernameFromEmail(email) || "N/A";

//       return `${index + 1}. PersonCode: ${code} | Email: ${email} | Username: ${username}`;
//     }),
//     "",
//     "========================================",
//   ].join("\n");

//   fs.writeFileSync(UNMATCHED_CODES_FILE, txtContent, "utf8");

//   // ========================================
//   // 10. Results
//   // ========================================

//   console.log("");
//   console.log("========================================");
//   console.log("RESULT");
//   console.log("========================================");
//   console.log(`Unique PersonCodes: ${uniquePersonCodes.length}`);
//   console.log(`Matched ADUserNames: ${uniqueADUserNames.length}`);
//   console.log(`Clean UserNames: ${uniqueCleanUserNames.length}`);
//   console.log(`Unmatched PersonCodes: ${unmatchedCodes.length}`);
//   console.log(`Unmatched UserNames: ${uniqueUnmatchedUserNames.length}`);
//   console.log(`Unmatched codes file: ${UNMATCHED_CODES_FILE}`);

//   // ========================================
//   // 11. Display clean usernames
//   // ========================================

//   console.log("");
//   console.log("Clean UserNames:");

//   for (const userName of cleanUserNamesMap.keys()) {
//     console.log(userName);
//   }

//   // ========================================
//   // 12. Display unmatched codes
//   // ========================================

//   if (unmatchedCodes.length > 0) {
//     console.log("");
//     console.log("Unmatched PersonCodes:");

//     for (const personCode of unmatchedCodes) {
//       const email = requesterEmailsByPersonCode.get(personCode);
//       console.log(`${personCode} -> ${email || "No email"}`);
//     }
//   }

//   // ========================================
//   // 13. Enable impersonation for matched users
//   // ========================================

//   console.log("");
//   console.log("========================================");
//   console.log("ENABLE IMPERSONATION");
//   console.log("========================================");

//   let enableSuccessCount = 0;
//   let enableFailedCount = 0;

//   for (const [username, { firstName, lastName }] of cleanUserNamesMap) {
//     const success = await impersonateUser(username, true, firstName, lastName);

//     if (success) {
//       enableSuccessCount++;
//     } else {
//       enableFailedCount++;
//     }
//   }

//   // ========================================
//   // 14. Disable impersonation for unmatched users
//   // ========================================

//   console.log("");
//   console.log("========================================");
//   console.log("DISABLE IMPERSONATION FOR UNMATCHED USERS");
//   console.log("========================================");

//   let disableSuccessCount = 0;
//   let disableFailedCount = 0;

//   for (const username of unmatchedUserNames) {
//     const names = unmatchedNamesByUsername.get(username) || {
//       firstName: "",
//       lastName: "",
//     };

//     const success = await impersonateUser(
//       username,
//       false,
//       names.firstName,
//       names.lastName,
//     );

//     if (success) {
//       disableSuccessCount++;
//     } else {
//       disableFailedCount++;
//     }
//   }

//   // ========================================
//   // 15. Final summary
//   // ========================================

//   console.log("");
//   console.log("========================================");
//   console.log("FINAL SUMMARY");
//   console.log("========================================");

//   console.log(`PersonCodes: ${uniquePersonCodes.length}`);
//   console.log(`Matched users: ${uniqueCleanUserNames.length}`);
//   console.log(`Unmatched PersonCodes: ${unmatchedCodes.length}`);
//   console.log(`Unmatched usernames: ${uniqueUnmatchedUserNames.length}`);
//   console.log("");
//   console.log(`Enable impersonation - Success: ${enableSuccessCount}`);
//   console.log(`Enable impersonation - Failed: ${enableFailedCount}`);
//   console.log(`Disable impersonation - Success: ${disableSuccessCount}`);
//   console.log(`Disable impersonation - Failed: ${disableFailedCount}`);
// }

// main().catch((error) => {
//   console.error("");
//   console.error("ERROR:");

//   if (error.response) {
//     console.error("Status:", error.response.status);
//     console.error("Response:", error.response.data);
//   } else {
//     console.error(error.message);
//   }

//   process.exit(1);
// });

// ||||||||||||||||||||||||||||||||||||   OTHER USERS   ||||||||||||||||||||||||||||||||||||
const ExcelJS = require("exceljs");
const axios = require("axios");
const fs = require("fs");
const path = require("path");
const https = require("https");

((USER_INFO_SERVICE_INTERNAL_TOKEN =
  "Basic aHJtc2FwaXNvYzpJcHNlY0BtaXNAMjAxOA=="),
  (USER_INFO_SERVICE_URL = "https://hrmsapi.iranet.net"));

const ISC_ORGANIZATION_ID = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const ADMIN_IDP_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIwMDQwNDg5Zi0yOTVhLTQzOWEtYjExNi0wZDY5NTY4NmE1NTAiLCJpYXQiOjE3OTY0NTYzMzUsImV4cCI6MTc5NjU0MjczNX0.pJqkSDwgU0mJFYq-hQlh6y-H7X5SwQPRIXIVC4VMr6c";

const EXCEL_FILE = "./person-amniat.xlsx";
const UNMATCHED_CODES_FILE = path.join(__dirname, "unmatchedCodes.txt");

const IMPERSONATE_API_URL =
  "https://api-development.secuscope.iranet.net/resource/idp/api/v1/users/impersonate/data-migration";

const httpsAgent = new https.Agent({ rejectUnauthorized: false });

// ============================================================
// Excel column mapping (1-based, matches the new layout)
// ============================================================
const COLUMNS = {
  PERSON_CODE: 1, // PersonCode
  REQUESTER_NAME: 2, // RequesterName
  REQUESTER_EMAIL: 3, // RequesterEmail
  REQUESTER_SEX_ID: 4, // RequesterSexID
  PERSON_CODE_BOSS: 5, // PersonCode_Boss
  EMAIL: 6, // Email
};

// ============================================================
// Helpers
// ============================================================

function getCellValue(cell) {
  if (!cell) return "";
  const value = cell.value;
  if (value === null || value === undefined) return "";

  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return String(value);
  }

  if (typeof value === "object") {
    if (Array.isArray(value.richText)) {
      return value.richText.map((rt) => rt.text || "").join("");
    }
    if (value.result !== undefined && value.result !== null) {
      return String(value.result);
    }
    if (value.text !== undefined && value.text !== null) {
      return String(value.text);
    }
    if (value.hyperlink !== undefined) {
      return String(value.hyperlink);
    }
  }

  return String(value);
}

function extractUsernameFromEmail(rawEmail) {
  if (!rawEmail) return "";
  let email = String(rawEmail).trim();
  email = email.replace(/^mailto:/i, "").trim();

  const atIndex = email.indexOf("@");
  if (atIndex === -1) return "";

  let username = email.slice(0, atIndex).trim();

  const lastSpace = username.lastIndexOf(" ");
  if (lastSpace !== -1) {
    username = username.slice(lastSpace + 1).trim();
  }

  username = username.replace(/[<>]/g, "").trim();
  return username;
}

function normalizeCode(v) {
  return String(v)
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\u00A0/g, "")
    .trim();
}

function splitFullName(fullName) {
  const parts = String(fullName || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function stripDomainPrefix(adUserName) {
  return String(adUserName)
    .trim()
    .replace(/^iranet\\+/i, "")
    .trim();
}

// ============================================================
// Impersonate API
// ============================================================

async function impersonateUser(username, isEnable, firstName, lastName) {
  if (
    typeof username !== "string" ||
    !username.trim() ||
    username === "[object Object]"
  ) {
    console.error(`✗ Invalid username (skipped):`, username);
    return false;
  }

  try {
    console.log(
      `${isEnable ? "Enabling" : "Disabling"} impersonation for: ${username} (${firstName} ${lastName})`,
    );

    const response = await axios.post(
      IMPERSONATE_API_URL,
      {
        isEnable,
        username: username.toLowerCase(),
        firstName,
        lastName,
      },
      {
        headers: {
          Cookie: `admin_access_token=${ADMIN_IDP_TOKEN}`,
          "Content-Type": "application/json",
        },
        httpsAgent,
      },
    );

    console.log(
      `✓ ${username} - isEnable: ${isEnable} - Status: ${response.status}`,
    );
    return true;
  } catch (error) {
    console.error(`✗ ${username} - isEnable: ${isEnable} - Failed`);
    if (error.response) {
      console.error("Status:", error.response.status);
      console.error("Response:", error.response.data);
    } else {
      console.error(error.message);
    }
    return false;
  }
}

// ============================================================
// Main
// ============================================================

async function main() {
  // ---------- 1. Fetch employees ----------
  console.log("Calling employees API...");
  const response = await axios.get(
    `${USER_INFO_SERVICE_URL}/api/v1/GetAllEmployees/${ISC_ORGANIZATION_ID}/true?JustActiveEmployee=true`,
    {
      headers: { Authorization: USER_INFO_SERVICE_INTERNAL_TOKEN },
    },
  );

  const employees = response.data;
  console.log(`API returned ${employees.length} employees`);

  const employeesByPersonnelCode = new Map();
  for (const employee of employees) {
    if (
      employee.PersonnelCode !== null &&
      employee.PersonnelCode !== undefined
    ) {
      employeesByPersonnelCode.set(
        String(employee.PersonnelCode).trim(),
        employee,
      );
    }
  }

  console.log(
    `Created employee lookup map with ${employeesByPersonnelCode.size} entries`,
  );

  // ---------- 2. Read Excel ----------
  console.log(`Reading Excel file: ${EXCEL_FILE}`);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(EXCEL_FILE);

  const worksheet = workbook.worksheets[0];
  console.log(`Processing worksheet: ${worksheet.name}`);

  // ---------- DEBUG: dump headers ----------
  console.log("");
  console.log("========================================");
  console.log("DEBUG: EXCEL HEADERS");
  console.log("========================================");
  worksheet.getRow(1).eachCell({ includeEmpty: true }, (cell, colNumber) => {
    console.log(`Column ${colNumber}: "${getCellValue(cell)}"`);
  });

  // ---------- 3. Parse rows ----------
  // Structure stored per PersonCode:
  //   { fullName, requesterEmail, sexId, bossPersonCode, email }
  const personCodes = new Set();
  const requesterInfoByPersonCode = new Map();

  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return; // skip header

    const personCode = getCellValue(row.getCell(COLUMNS.PERSON_CODE)).trim();
    if (personCode === "") return;

    const fullName = getCellValue(row.getCell(COLUMNS.REQUESTER_NAME)).trim();
    const requesterEmail = getCellValue(
      row.getCell(COLUMNS.REQUESTER_EMAIL),
    ).trim();
    const sexId = getCellValue(row.getCell(COLUMNS.REQUESTER_SEX_ID)).trim();
    const bossPersonCode = getCellValue(
      row.getCell(COLUMNS.PERSON_CODE_BOSS),
    ).trim();
    const email = getCellValue(row.getCell(COLUMNS.EMAIL)).trim();

    personCodes.add(personCode);

    // First row wins for a given PersonCode (duplicates handled silently)
    if (!requesterInfoByPersonCode.has(personCode)) {
      requesterInfoByPersonCode.set(personCode, {
        fullName,
        requesterEmail: requesterEmail.replace(/^mailto:/i, "").trim(),
        sexId,
        bossPersonCode,
        email,
      });
    }
  });

  console.log("");
  console.log(`Found ${personCodes.size} unique PersonCodes`);

  // ---------- 4. Match PersonCodes against employees ----------
  // Build normalized lookup to be tolerant of whitespace / hidden chars
  const normalizedApiMap = new Map();
  for (const [code, employee] of employeesByPersonnelCode) {
    normalizedApiMap.set(normalizeCode(code), employee);
  }

  const matchedEmployeesByPersonCode = new Map(); // personCode -> employee
  const unmatchedPersonCodes = new Set();
  const matchedButNoADUsername = [];

  for (const personCode of personCodes) {
    const employee =
      employeesByPersonnelCode.get(personCode) ||
      normalizedApiMap.get(normalizeCode(personCode));

    if (!employee) {
      unmatchedPersonCodes.add(personCode);
      continue;
    }

    if (!employee.ADUserName) {
      matchedButNoADUsername.push(personCode);
      continue;
    }

    matchedEmployeesByPersonCode.set(personCode, employee);
  }

  console.log(
    `Matched (with ADUserName): ${matchedEmployeesByPersonCode.size}`,
  );
  console.log(`Matched but NO ADUserName: ${matchedButNoADUsername.length}`);
  console.log(`Unmatched PersonCodes:     ${unmatchedPersonCodes.size}`);

  if (matchedButNoADUsername.length > 0) {
    console.log("");
    console.log("First 10 employees matched but without ADUserName:");
    matchedButNoADUsername.slice(0, 10).forEach((c, i) => {
      console.log(`  [${i + 1}] PersonCode="${c}"`);
    });
    if (matchedButNoADUsername.length > 10) {
      console.log(`  ... and ${matchedButNoADUsername.length - 10} more.`);
    }
  }

  // ---------- 5. Build clean usernames for ENABLE ----------
  // Map: cleanUsername -> { firstName, lastName }
  const enableTargets = new Map();

  for (const [personCode, employee] of matchedEmployeesByPersonCode) {
    const cleanUserName = stripDomainPrefix(employee.ADUserName);
    if (!cleanUserName) continue;

    const info = requesterInfoByPersonCode.get(personCode) || {};
    const { firstName, lastName } = splitFullName(info.fullName);

    enableTargets.set(cleanUserName, { firstName, lastName });
  }

  // ---------- 6. Build usernames for DISABLE (unmatched) ----------
  // Fall back to RequesterEmail; if that's empty, try Email column.
  const disableTargets = new Map(); // cleanUsername -> { firstName, lastName }
  const unmatchedDetails = []; // for the report file

  for (const personCode of unmatchedPersonCodes) {
    const info = requesterInfoByPersonCode.get(personCode) || {};

    const emailForUsername = info.requesterEmail || info.email || "";
    const username = extractUsernameFromEmail(emailForUsername);

    const { firstName, lastName } = splitFullName(info.fullName);

    unmatchedDetails.push({
      personCode,
      requesterEmail: info.requesterEmail || "",
      email: info.email || "",
      username: username || "N/A",
      fullName: info.fullName || "",
    });

    if (username && username !== "[object Object]") {
      disableTargets.set(username, { firstName, lastName });
    } else {
      console.warn(
        `⚠ Could not derive a username for PersonCode: ${personCode} (emails: "${info.requesterEmail || ""}" / "${info.email || ""}")`,
      );
    }
  }

  // ---------- 7. Write unmatched report ----------
  const timestamp = new Date().toISOString();

  const txtContent = [
    "========================================",
    "Unmatched PersonCodes",
    "========================================",
    `Generated: ${timestamp}`,
    `Total unmatched codes: ${unmatchedDetails.length}`,
    "",
    ...unmatchedDetails.map((d, index) => {
      return (
        `${index + 1}. PersonCode: ${d.personCode}` +
        ` | Name: ${d.fullName || "N/A"}` +
        ` | RequesterEmail: ${d.requesterEmail || "N/A"}` +
        ` | Email: ${d.email || "N/A"}` +
        ` | Username: ${d.username}`
      );
    }),
    "",
    "========================================",
  ].join("\n");

  fs.writeFileSync(UNMATCHED_CODES_FILE, txtContent, "utf8");

  // ---------- 8. Print summary ----------
  console.log("");
  console.log("========================================");
  console.log("RESULT");
  console.log("========================================");
  console.log(`Unique PersonCodes: ${personCodes.size}`);
  console.log(`Enable targets:     ${enableTargets.size}`);
  console.log(`Disable targets:    ${disableTargets.size}`);
  console.log(`Unmatched codes file: ${UNMATCHED_CODES_FILE}`);

  console.log("");
  console.log("Enable usernames:");
  for (const u of enableTargets.keys()) console.log(`  ${u}`);

  if (disableTargets.size > 0) {
    console.log("");
    console.log("Disable usernames:");
    for (const u of disableTargets.keys()) console.log(`  ${u}`);
  }

  // ---------- 9. Enable impersonation for matched ----------
  console.log("");
  console.log("========================================");
  console.log("ENABLE IMPERSONATION");
  console.log("========================================");

  let enableSuccess = 0;
  let enableFailed = 0;

  for (const [username, { firstName, lastName }] of enableTargets) {
    const ok = await impersonateUser(username, true, firstName, lastName);
    ok ? enableSuccess++ : enableFailed++;
  }

  // ---------- 10. Disable impersonation for unmatched ----------
  console.log("");
  console.log("========================================");
  console.log("DISABLE IMPERSONATION FOR UNMATCHED USERS");
  console.log("========================================");

  let disableSuccess = 0;
  let disableFailed = 0;

  for (const [username, { firstName, lastName }] of disableTargets) {
    const ok = await impersonateUser(username, false, firstName, lastName);
    ok ? disableSuccess++ : disableFailed++;
  }

  // ---------- 11. Final summary ----------
  console.log("");
  console.log("========================================");
  console.log("FINAL SUMMARY");
  console.log("========================================");
  console.log(`PersonCodes:          ${personCodes.size}`);
  console.log(`Enable targets:       ${enableTargets.size}`);
  console.log(`Disable targets:      ${disableTargets.size}`);
  console.log(`Unmatched codes:      ${unmatchedDetails.length}`);
  console.log("");
  console.log(`Enable  - Success: ${enableSuccess} | Failed: ${enableFailed}`);
  console.log(
    `Disable - Success: ${disableSuccess} | Failed: ${disableFailed}`,
  );
}

main().catch((error) => {
  console.error("");
  console.error("ERROR:");
  if (error.response) {
    console.error("Status:", error.response.status);
    console.error("Response:", error.response.data);
  } else {
    console.error(error.message);
  }
  process.exit(1);
});
