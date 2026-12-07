const ExcelJS = require("exceljs");
const axios = require("axios");
const https = require("https");

const BASE_URL =
  "https://sampa-api-development.secuscope.iranet.net/sampa/api/v1/admin";
const ADMIN_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkY2VlODQ0Yy1mMjFhLTQxMzgtYTMzNi0xYTkxNTliNTg1Y2YiLCJpYXQiOjE3OTY0NjE2MTcsImV4cCI6MTc5NjU0ODAxN30.gHZNWgBAntLhGJInKtOyDVJF6HzPuT0VOfo6kskBtY0";
// ============================================================
// Config
// ============================================================

const CONFIG = {
  API_CONCURRENCY: 5,
};

const httpsAgent = new https.Agent({
  rejectUnauthorized: false,
  keepAlive: true,
  maxSockets: CONFIG.API_CONCURRENCY * 2,
});

const ASSESSMENT_TYPE_URL = `${BASE_URL}/assessment-type`;
const TESTCASE_GROUP_URL = `${BASE_URL}/test-case/group`;

// ============================================================
// Helpers
// ============================================================

function getAuthHeaders() {
  return {
    accept: "application/json",
    "Content-Type": "application/json",
    Cookie: `admin_access_token=${ADMIN_TOKEN}`,
  };
}

function logError(message, error) {
  console.error(`❌ ${message}`);

  if (error.response) {
    console.error("Status:", error.response.status);
    console.error("Response:", JSON.stringify(error.response.data, null, 2));
  } else {
    console.error("Error:", error.message);
  }
}

// ============================================================
// Get Assessment Types
// ============================================================

async function getAssessmentTypes(name) {
  try {
    const response = await axios.get(ASSESSMENT_TYPE_URL, {
      params: {
        skip: 0,
        take: 100,
        name,
      },
      headers: getAuthHeaders(),
      httpsAgent,
    });

    const assessmentTypes = response.data?.data?.data;

    if (!Array.isArray(assessmentTypes)) {
      console.warn(
        `⚠️ Unexpected assessment type response for "${name}":`,
        JSON.stringify(response.data, null, 2),
      );

      return [];
    }

    return assessmentTypes;
  } catch (error) {
    logError(`Failed to find assessment types for "${name}"`, error);

    return [];
  }
}

// ============================================================
// Find Existing Testcase Group
// ============================================================

async function getTestcaseGroup(name, assessmentTypeId) {
  try {
    const response = await axios.get(`${TESTCASE_GROUP_URL}/data-migration`, {
      params: {
        skip: 0,
        take: 100,
        name,
        assessmentTypeId,
      },
      headers: getAuthHeaders(),
      httpsAgent,
    });

    const groups = response.data?.data?.data;

    if (!Array.isArray(groups)) {
      console.warn(
        `⚠️ Unexpected testcase group response for "${name}"`,
        JSON.stringify(response.data, null, 2),
      );

      return null;
    }

    const existingGroup = groups.find(
      (group) =>
        String(group.name ?? "").trim() === String(name ?? "").trim() &&
        String(group.assessmentTypeId) === String(assessmentTypeId),
    );

    return existingGroup || null;
  } catch (error) {
    logError(
      `Failed to find testcase group "${name}" for assessmentTypeId "${assessmentTypeId}"`,
      error,
    );

    return null;
  }
}

// ============================================================
// Create Testcase Group
// ============================================================

async function createTestcaseGroup({
  legacyId,
  name,
  nameFa,
  assessmentTypeId,
}) {
  try {
    const payload = {
      name,
      nameFa,
      description: null,
      testcaseItems: [],
      assessmentTypeId,
      legacyId: String(legacyId),
    };

    console.log("📤 Creating testcase group with payload:");
    console.log(JSON.stringify(payload, null, 2));

    const response = await axios.post(TESTCASE_GROUP_URL, payload, {
      headers: getAuthHeaders(),
      httpsAgent,
    });

    return response.data;
  } catch (error) {
    logError(
      `Failed to create testcase group "${name}" for assessmentTypeId "${assessmentTypeId}"`,
      error,
    );

    return null;
  }
}

// ============================================================
// Process One Assessment Type
// ============================================================

async function processAssessmentType({
  legacyId,
  name,
  nameFa,
  assessmentType,
}) {
  const assessmentTypeId = assessmentType.id;

  if (!assessmentTypeId) {
    console.warn(
      "⚠️ Assessment type does not have an ID:",
      JSON.stringify(assessmentType, null, 2),
    );

    return;
  }

  console.log("");
  console.log("----------------------------------------");
  console.log("Assessment Type");
  console.log("----------------------------------------");
  console.log("Name:", assessmentType.name);
  console.log("ID:", assessmentTypeId);

  const existingGroup = await getTestcaseGroup(name, assessmentTypeId);

  if (existingGroup) {
    console.log("⏭️ Testcase group already exists. Skipping.");
    console.log({
      id: existingGroup.id,
      name: existingGroup.name,
      assessmentTypeId: existingGroup.assessmentTypeId,
    });

    return;
  }

  console.log(
    `Creating testcase group "${name}" for assessment type "${assessmentType.name}"...`,
  );

  const createdGroup = await createTestcaseGroup({
    legacyId,
    name,
    nameFa,
    assessmentTypeId,
  });

  if (createdGroup) {
    console.log("✅ Testcase group created successfully.");
    console.log(JSON.stringify(createdGroup, null, 2));
  } else {
    console.log("⚠️ Testcase group was not created.");
  }
}

// ============================================================
// Process One Excel Row
// ============================================================

async function processRow(row, rowNumber) {
  const legacyId = row.getCell(1).value;
  const name = row.getCell(2).value;
  const nameFa = row.getCell(3).value;
  const layer = row.getCell(4).value;

  if (!name) {
    console.warn(`⚠️ Row ${rowNumber} has no name. Skipping.`);

    return;
  }

  const layers = String(layer || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);

  const uniqueLayers = [...new Set(layers)];

  console.log("");
  console.log("========================================");
  console.log(`Processing row ${rowNumber}`);
  console.log("========================================");

  console.log({
    legacyId,
    name,
    nameFa,
    layers: uniqueLayers,
  });

  // ==========================================================
  // Process every layer
  // ==========================================================

  for (const layerName of uniqueLayers) {
    console.log("");
    console.log("========================================");
    console.log(`Processing layer: ${layerName}`);
    console.log("========================================");

    const assessmentTypes = await getAssessmentTypes(layerName);

    if (assessmentTypes.length === 0) {
      console.warn(`⚠️ No assessment types found for layer "${layerName}"`);

      continue;
    }

    console.log(
      `Found ${assessmentTypes.length} assessment type(s) for "${layerName}":`,
    );

    console.log(
      JSON.stringify(
        assessmentTypes.map((type) => ({
          id: type.id,
          name: type.name,
        })),
        null,
        2,
      ),
    );

    // ========================================================
    // Process every assessment type
    // ========================================================

    for (const assessmentType of assessmentTypes) {
      await processAssessmentType({
        legacyId,
        name,
        nameFa,
        assessmentType,
      });
    }
  }
}

// ============================================================
// Read Excel
// ============================================================

async function readExcel(filePath) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(filePath);
  const worksheet = workbook.worksheets[0];

  if (!worksheet) {
    throw new Error("No worksheet found in Excel file.");
  }

  console.log(`📄 Worksheet: "${worksheet.name}"`);
  console.log(`📊 Total rows: ${worksheet.rowCount}`);

  for (let rowNumber = 2; rowNumber <= worksheet.rowCount; rowNumber++) {
    try {
      const row = worksheet.getRow(rowNumber);

      await processRow(row, rowNumber);
    } catch (error) {
      console.error("");
      console.error("========================================");
      console.error(`❌ ERROR PROCESSING ROW ${rowNumber}`);
      console.error("========================================");

      console.error(
        JSON.stringify(
          {
            message: error.message,
            stack: error.stack,
          },
          null,
          2,
        ),
      );

      continue;
    }
  }

  console.log("");
  console.log("========================================");
  console.log("✅ Migration finished");
  console.log("========================================");
}

// ============================================================
// Start Migration
// ============================================================

readExcel("./testcase-groups.xlsx").catch((error) => {
  console.error("");
  console.error("========================================");
  console.error("❌ Migration failed");
  console.error("========================================");

  console.error(
    JSON.stringify(
      {
        message: error.message,
        stack: error.stack,
      },
      null,
      2,
    ),
  );

  process.exit(1);
});
