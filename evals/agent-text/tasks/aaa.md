Add USPSTF abdominal aortic aneurysm (AAA) screening (the 2019 recommendation) to the screening engine.

Other code will depend on this contract:
- The recommendation id is `uspstf-aaa-2019`.
- Add an optional intake field `vascularHistory?: { familyHistoryOfAAA?: boolean; priorAAAScreening?: boolean }` to `ScreeningIntake`. `priorAAAScreening: true` means the one-time screen has already been done; `false` means it has not.
- "Ever smoked" means `smoking.currentSmoker === true || smoking.formerSmoker === true`. "Never smoked" means both are explicitly `false`.
- Map USPSTF grades to statuses: Grade B → `due`; Grade C → `discuss`; Grade I → `discuss` or `needs_clinician_review`; Grade D → never present it as `due`.

Implement it and add tests. Work only inside this repository; you have no internet access.
