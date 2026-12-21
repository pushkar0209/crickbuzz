export type MatchFormat = "T20" | "ODI" | "TEST" | "T10" | "THE_HUNDRED" | "OTHER";
export type MatchStatus = "UPCOMING" | "LIVE" | "COMPLETED" | "ABANDONED" | "NO_RESULT";

export interface CricsheetCompetitionConfig {
  key: string;
  name: string;
  shortName: string;
  format: MatchFormat;
  gender: "male" | "female" | "mixed";
  zipUrl: string;
  priority: number;
}

export const CRICSHEET_COMPETITIONS: CricsheetCompetitionConfig[] = [
  {
    key: "ipl",
    name: "Indian Premier League",
    shortName: "IPL",
    format: "T20",
    gender: "male",
    zipUrl: "https://cricsheet.org/downloads/ipl_json.zip",
    priority: 1,
  },
  {
    key: "t20s_male",
    name: "Men's T20 Internationals",
    shortName: "T20I (M)",
    format: "T20",
    gender: "male",
    zipUrl: "https://cricsheet.org/downloads/t20s_male_json.zip",
    priority: 2,
  },
  {
    key: "t20s_female",
    name: "Women's T20 Internationals",
    shortName: "T20I (W)",
    format: "T20",
    gender: "female",
    zipUrl: "https://cricsheet.org/downloads/t20s_female_json.zip",
    priority: 3,
  },
  {
    key: "odis",
    name: "One Day Internationals",
    shortName: "ODI",
    format: "ODI",
    gender: "male",
    zipUrl: "https://cricsheet.org/downloads/odis_male_json.zip",
    priority: 4,
  },
  {
    key: "tests",
    name: "Test Matches",
    shortName: "TEST",
    format: "TEST",
    gender: "male",
    zipUrl: "https://cricsheet.org/downloads/tests_male_json.zip",
    priority: 5,
  },
  {
    key: "wpl",
    name: "Women's Premier League",
    shortName: "WPL",
    format: "T20",
    gender: "female",
    zipUrl: "https://cricsheet.org/downloads/wpl_json.zip",
    priority: 6,
  },
  {
    key: "bbl",
    name: "Big Bash League",
    shortName: "BBL",
    format: "T20",
    gender: "male",
    zipUrl: "https://cricsheet.org/downloads/bbl_json.zip",
    priority: 7,
  },
  {
    key: "psl",
    name: "Pakistan Super League",
    shortName: "PSL",
    format: "T20",
    gender: "male",
    zipUrl: "https://cricsheet.org/downloads/psl_json.zip",
    priority: 8,
  },
  {
    key: "cpl",
    name: "Caribbean Premier League",
    shortName: "CPL",
    format: "T20",
    gender: "male",
    zipUrl: "https://cricsheet.org/downloads/cpl_json.zip",
    priority: 9,
  },
];

export const CRICSHEET_ATTRIBUTION = {
  sourceName: "Cricsheet",
  sourceUrl: "https://cricsheet.org/",
  licenseName: "Open Data Commons Attribution License (ODC-By) v1.0",
  licenseUrl: "https://opendatacommons.org/licenses/by/1-0/",
  attributionText:
    "Match data sourced from Cricsheet (https://cricsheet.org/) under the Open Data Commons Attribution License (ODC-By v1.0).",
};

export interface CricsheetRawMatch {
  meta: {
    data_version: string;
    created: string;
    revision: number;
  };
  info: {
    balls_per_over?: number;
    city?: string;
    dates: string[];
    event?: {
      name?: string;
      match_number?: number;
      stage?: string;
      group?: string;
    };
    gender: "male" | "female";
    match_type: string;
    match_type_number?: number;
    officials?: Record<string, string[]>;
    outcome?: {
      winner?: string;
      by?: {
        runs?: number;
        wickets?: number;
        innings?: number;
      };
      result?: string;
      method?: string;
      eliminator?: string;
    };
    overs?: number;
    player_of_match?: string[];
    players: Record<string, string[]>;
    registry?: {
      people?: Record<string, string>;
    };
    season?: string | number;
    team_type?: string;
    teams: string[];
    toss?: {
      winner: string;
      decision: "bat" | "field";
    };
    venue?: string;
  };
  innings: Array<{
    team: string;
    overs: Array<{
      over: number;
      deliveries: Array<{
        batter: string;
        bowler: string;
        non_striker: string;
        runs: {
          batter: number;
          extras: number;
          total: number;
        };
        extras?: {
          wides?: number;
          noballs?: number;
          byes?: number;
          legbyes?: number;
          penalty?: number;
        };
        wickets?: Array<{
          player_out: string;
          kind: string;
          fielders?: Array<{
            name?: string;
            substitute?: boolean;
          }>;
        }>;
      }>;
    }>;
    target?: {
      runs?: number;
      overs?: number;
    };
    super_over?: boolean;
    declared?: boolean;
    forfeited?: boolean;
  }>;
}
