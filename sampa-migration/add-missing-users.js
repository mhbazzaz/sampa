const axios = require("axios");
const https = require("https");
const fs = require("fs");

// ================== CONFIG ==================
const IMPERSONATE_API_URL =
  "https://api-development.secuscope.iranet.net/resource/idp/api/v1/users/impersonate/data-migration";

// Set ADMIN_IDP_TOKEN as an environment variable.
// Do not hardcode or commit your JWT token.

const ADMIN_IDP_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkY2VlODQ0Yy1mMjFhLTQxMzgtYTMzNi0xYTkxNTliNTg1Y2YiLCJpYXQiOjE3OTY0NjE2MTcsImV4cCI6MTc5NjU0ODAxN30.gHZNWgBAntLhGJInKtOyDVJF6HzPuT0VOfo6kskBtY0";

const isEnable = true;
const firstName = "";
const lastName = "";

if (!ADMIN_IDP_TOKEN) {
  throw new Error("ADMIN_IDP_TOKEN environment variable is missing.");
}
// ===========================================

const httpsAgent = new https.Agent({
  rejectUnauthorized: false,
});

// Unique usernames (domain prefix removed, lowercase)
const usernames = [
  "r_yousefian",
  "f_yousefi",
  "v_mohammadi",
  "m_yazdani",
  "v_alahvakil",
  "m_shirzadeh",
  "s_zanganehpour",
  "e_mollaahmadi",
  "k_hayrapetian",
  "f_moradi",
  "f_younesi",
  "m_khalilian",
  "n_sheydaei",
  "f_safaee",
  "m_mansourzadeh",
  "m_asgari",
  "a_rahmany",
  "m_arabdashti",
  "m_danapour",
  "m_arian",
  "r_mousanejad",
  "sm_hosseini",
  "s_ghadiri",
  "m_rostamian",
  "s_karim",
  "me_sharifi",
  "e_mehregan",
  "fa_alizadeh",
  "a_megerdoumian",
  "m_dehghan",
  "m_aliakbarzadeh",
  "m_khosrojerdi",
  "z_babakhani",
  "h_karimiaram",
  "mr_afshar",
  "sh_belikshahi",
  "m_moradzadeh",
  "s_mehdipour",
  "m_mirzaeyan",
  "m_kalantari",
  "sh_heydarzadeh",
  "s_ghahremani",
  "m_shirkhani",
  "m_afshar",
  "h_salehi",
  "a_hojati",
  "m_arasteh",
  "m_yasini",
  "a_khanipour",
  "a_jankeh",
  "h_aghajani",
  "m_mohamadi",
  "n_safari",
  "e_hashami",
  "ar_moradi",
  "a_parsa",
  "mo_abbasi",
  "m_beiraghdar",
  "m_khandan",
  "m_nayebi",
  "e_esmaeili",
  "a_nazarbegi",
  "m_pilehforooshan",
  "a_tehrani",
  "s_abbasy",
  "r_alinejad",
  "s_nabavi",
  "s_heydari",
  "s_mirzaei",
  "z_farmani",
  "z_mojaradviand",
  "me_maleki",
  "s_rasouli",
  "r_shahidy",
  "n_nateghi",
  "d_karimi",
  "mo_fathi",
  "d_mojahedi",
  "r_asadi",
  "z_naderi",
  "a_mahdavi",
  "m_hosseini",
  "h_shabani",
  "m_khodapasand",
  "j_ghadiri",
  "a_tofighi",
  "h_maghboli",
  "f_kalbasi",
  "i_irajian",
  "h_seyedi",
  "s_artayefeh",
  "n_fattahifar",
  "m_joudavi",
  "l_karbalaei",
  "a_darjani",
  "a_mahban",
  "a_chegini",
  "n_zarbakhsh",
  "e_rezaee",
  "h_talesh",
  "a_rostami",
  "m_najafi",
  "p_shabdiz",
  "a_haghighi",
  "a_ekhveh",
  "m_arabshahi",
  "f_gharaie",
  "m_mirbabaei",
  "r_sadraei",
  "p_taghizade",
  "sh_boroon",
  "a_shoaei",
  "s_naghdiani",
  "n_rouhi",
  "h_tavakoli",
  "m_taheri",
  "a_kourani",
  "m_eydimorad",
  "a_moghaddam",
  "b_raeisifard",
  "a_rezaee",
  "s_asghari",
  "b_shalmash",
  "a_abazari",
  "mi_jafari",
  "r_shabandoust",
  "m_salehian",
  "ma_shirazi",
  "e_bagheri",
  "m_ghasempour",
  "b_bagheri",
  "m_khalili",
  "z_mansouri",
  "r_rostamy",
  "m_amiri",
  "m_tavakoli",
  "m_majidi",
  "m_mirvakili",
  "m_abbasinia",
  "h_gohargazi",
  "m_tabrizi",
  "ma_majidpour",
  "m_azarmi",
  "m_zareie",
  "m_maboodi",
  "a_hadadi",
  "r_sabzpoushan",
  "m_abdollahzadeh",
  "z_dabiri",
  "e_javidpour",
  "s_amiri",
  "r_ataee",
  "be_sadeghi",
  "o_hajikhani",
  "a_askari",
  "m_tashakori",
  "f_mohammadi",
  "e_farahmandvala",
  "a_ahmadi",
  "e_janani",
  "ha_mousavi",
  "r_behrouzi",
  "ma_salimi",
  "a_chegeni",
  "t_ghahremani",
  "n_bourani",
  "m_goodarz",
  "m_pournikoo",
  "ana_karimi",
  "a_tajik",
  "m_shadkam",
  "a_ranjbar",
  "f_fadaei",
  "sh_bagheri",
  "p_afsharpour",
  "s_nazari",
  "n_shahbazi",
  "f_sharifian",
  "m_ghaseminejad",
  "s_tavakolizadeh",
  "h_kavousi",
  "m_gerami",
  "s_homayouni",
  "m_masoumy",
  "p_sharifi",

  // Newly added usernames from REQUESTER_NOT_FOUND logs
  "h_mahmoudi",
  "a_darabi",
  "a_yaghoobzadeh",
  "m_mehrabi",
];

// ================== MAIN ITERATION ==================
async function impersonateUsers() {
  const results = [];

  // Remove duplicates and normalize usernames.
  const uniqueUsernames = [
    ...new Set(usernames.map((username) => username.trim().toLowerCase())),
  ];

  for (let index = 0; index < uniqueUsernames.length; index++) {
    const username = uniqueUsernames[index];

    console.log(
      `[${index + 1}/${uniqueUsernames.length}] Impersonating: ${username}`,
    );

    try {
      const response = await axios.post(
        IMPERSONATE_API_URL,
        {
          isEnable,
          username,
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

      console.log(`  Success: ${username} (status ${response.status})`);

      results.push({
        username,
        status: "success",
        data: response.data,
      });
    } catch (error) {
      const status = error.response?.status ?? "N/A";

      const message =
        error.response?.data?.message || error.message || "Unknown error";

      console.error(`  Failed: ${username} (status ${status}) — ${message}`);

      results.push({
        username,
        status: "error",
        httpStatus: status,
        error: message,
        data: error.response?.data,
      });
    }
  }

  // ================== SUMMARY ==================
  const successCount = results.filter(
    (result) => result.status === "success",
  ).length;

  const failCount = results.length - successCount;

  console.log("\n===== DONE =====");
  console.log(
    `Total: ${results.length} | Success: ${successCount} | Failed: ${failCount}`,
  );

  return results;
}

// ================== EXECUTION ==================
impersonateUsers()
  .then((results) => {
    fs.writeFileSync(
      "impersonate-results.json",
      JSON.stringify(results, null, 2),
      "utf8",
    );

    console.log("Results written to impersonate-results.json");
  })
  .catch((error) => {
    console.error("Fatal error:", error);
    process.exit(1);
  });
