import type { Uni } from './types'

const checked = '2026-12-23'

export const routesB: Record<'A-Level' | 'IB', Uni[]> = {
  'A-Level': [
    {
      id: 'SIT',
      name: 'Singapore Institute of Technology',
      open: '2027-01-06',
      close: '2027-03-19',
      windowSource: 0,
      sources: [
        {
          title: 'SIT Undergraduate Admissions',
          url: 'https://www.singaporetech.edu.sg/admissions/undergraduate',
          checked,
          evidence:
            'AY2027 intake application period 6 January-19 March 2027; fee and supporting documents within 1 week after admission deadline; interviews mid-February to mid-May (Health Sciences 23 March-24 April); outcomes mid-April to mid-May; acceptance 24 May; appeal 25 May-2 June; matriculation June 2027; FYE end-August 2027.',
        },
        {
          title: 'SIT A-Levels Requirements',
          url: 'https://www.singaporetech.edu.sg/admissions/undergraduate/requirements/a-levels',
          checked,
          evidence:
            'For Singapore-Cambridge GCE A-Level from 2025 examinations onward, passes in at least two H2 subjects and General Paper in the same sitting, plus MTL requirement; from AY2026 Project Work pass required and UAS uses three H2 subjects and GP.',
        },
      ],
      facts: [
        {
          label: 'AY2027/28 A-Level application window',
          text: 'Online application 2027-01-06 to 2027-03-19; fee and supporting documents due within 1 week after the admission deadline.',
          source: 0,
        },
        {
          label: 'A-Level academic requirement',
          text: 'For 2025 and later Singapore-Cambridge GCE A-Level examinations: passes in at least two A/H2 subjects and General Paper offered in the same sitting; MTL requirement also applies. From AY2026 a Project Work pass is required.',
          source: 1,
        },
        {
          label: 'UAS and subject choice',
          text: 'From AY2026 UAS uses three H2 content-based subjects and General Paper; H1 MTL and/or a fourth H1/H2 subject may count if they improve the score. H2 KI is no longer accepted in lieu of GP.',
          source: 1,
        },
        {
          label: 'Selection and acceptance dates',
          text: 'Interviews mid-February to mid-May 2027 (Health Sciences Admission Exercise 2027-03-23 to 2027-04-24); offers mid-April to mid-May; acceptance 2027-05-24; appeal 2027-05-25 to 2027-06-02.',
          source: 0,
        },
        {
          label: 'Matriculation and FYE',
          text: 'Matriculation in June 2027; First-Year Experience induction programmes at end-August 2027.',
          source: 0,
        },
      ],
      docs: [
        { task: 'Submit online application by 2027-03-19 and rank up to 5 programme choices in preference order', source: 0 },
        { task: 'Prepare a personal statement covering passion, aptitude, relevant experience, awards and memberships', source: 0 },
        { task: 'Pay application fee and upload supporting documents online within 1 week after 2027-03-19', source: 0 },
        { task: 'Prepare for programme interview/screening and any required portfolio, essay or written/technical test', source: 0 },
        { task: 'Have Singapore-Cambridge A-Level results showing at least two H2 passes and GP in the same sitting; check MTL and Project Work requirements', source: 1 },
      ],
    },
    {
      id: 'SUTD',
      name: 'Singapore University of Technology and Design',
      resultsRelease: true,
      close: '2027-03-19',
      windowSource: 0,
      sources: [
        {
          title: 'SUTD Singapore-Cambridge GCE A-Level Application Timeline',
          url: 'https://www.sutd.edu.sg/admissions/undergraduate/singapore-cambridge-gce-a-level/application-timeline',
          checked,
          evidence:
            'AY2027 application period runs from the day of the 2026 GCE A-Level results release, tentatively 19-23 February 2027, to 19 March 2027; shortlisted applicants notified latest by end April; outcome email by mid-May; accept by deadline in offer letter.',
        },
        {
          title: 'SUTD Singapore-Cambridge GCE A-Level Criteria for Admission',
          url: 'https://www.sutd.edu.sg/admissions/undergraduate/singapore-cambridge-gce-a-level/criteria-for-admission/',
          checked,
          evidence:
            'Requires good passes in three H2 content-based subjects, General Paper and a pass in Project Work; H2 Mathematics and an H2 Science subject recommended. From AY2026 UAS uses three H2 subjects and GP, PW must be passed, and H2 KI is no longer accepted in lieu of GP. MTL requirement applies.',
        },
      ],
      facts: [
        {
          label: 'AY2027/28 A-Level application window',
          text: 'Opens on the day of the 2026 GCE A-Level results release, tentatively 2027-02-19 to 2027-02-23, and closes 2027-03-19. The release day is conditional and has no confirmed exact date yet.',
          source: 0,
        },
        {
          label: 'A-Level requirements',
          text: 'Good passes in three H2 content-based subjects, General Paper, and a pass in Project Work. H2 Mathematics and an H2 Science subject are recommended; H1/O-Level Mathematics and Science may also be considered.',
          source: 1,
        },
        {
          label: 'UAS from AY2026',
          text: 'UAS uses three H2 content-based subjects and General Paper; H1 MTL and/or a fourth H1/H2 subject may be considered if it improves the score. H2 KI is treated as an H2 content-based subject, not a GP substitute.',
          source: 1,
        },
        {
          label: 'Selection and outcome dates',
          text: 'Selected applicants attend an in-person or online conversation, notified latest by end April 2027; outcome email by mid-May 2027; acceptance deadline is stated in the offer letter.',
          source: 0,
        },
        {
          label: 'MTL requirement',
          text: 'Singapore Citizens and PRs must meet the MTL requirement; those who have not may still apply and, if accepted, must fulfil it during study. MTL exemption is facilitated through the university application.',
          source: 1,
        },
      ],
      docs: [
        { task: 'Submit one online application within the 2026 A-Level results release day to 2027-03-19 window; duplicate applications are not processed', source: 0 },
        { task: 'Check three H2 passes, General Paper and Project Work pass meet the A-Level admission requirements', source: 1 },
        { task: 'Check MTL requirement or submit an MTL exemption request through the application if applicable', source: 1 },
        { task: 'Respond to a conversation with SUTD faculty/leader if selected, notified latest by end April 2027', source: 0 },
        { task: 'Check outcome email by mid-May 2027 and accept by the deadline stated in the offer letter', source: 0 },
      ],
    },
    {
      id: 'SUSS',
      name: 'Singapore University of Social Sciences',
      open: '2026-11-19',
      close: '2027-03-19',
      windowSource: 0,
      sources: [
        {
          title: 'SUSS Full-time Undergraduate Application Guide',
          url: 'https://www.suss.edu.sg/admissions/application-process/how-to-apply/full-time-undergraduate-application-guide',
          checked,
          evidence:
            'AY2027 full-time e-application 19 November 2026-19 March 2027; one intake a year; interviews 18 January-8 June 2027; outcomes February-July 2027; appeal 1 April-28 May 2027; acceptance windows 4 January-24 May and 1 June-16 June 2027; matriculation 14 June-23 July 2027; orientation 31 July; Semester 1 starts 10 August 2027.',
        },
        {
          title: 'SUSS Full-time Undergraduate Admission Criteria',
          url: 'https://www.suss.edu.sg/admissions/application-process/eligibility/full-time-undergraduate-admission-criteria',
          checked,
          evidence:
            'Singapore-Cambridge GCE A-Level taken in 2025 or after requires passes in at least two H2 content-based subjects and GP in the same sitting, a Project Work pass, and MTL requirement. For 2024 or earlier, GP or KI in the same sitting plus PW and an H1 contrasting subject.',
        },
      ],
      facts: [
        {
          label: 'AY2027/28 A-Level application window',
          text: 'Full-time e-application 2026-11-19 to 2027-03-19; SUSS has one full-time admission intake a year, with matriculation 2027-06-14 to 2027-07-23 and Semester 1 starting 2027-08-10.',
          source: 0,
        },
        {
          label: 'A-Level requirements from 2025 examinations',
          text: 'Passes in at least two H2 content-based subjects and General Paper in the same sitting, a pass in Project Work, and fulfilment of the MTL requirement. H2 KI is no longer accepted in lieu of GP from AY2026.',
          source: 1,
        },
        {
          label: 'A-Level requirements for 2024 or earlier',
          text: 'Passes in at least two H2 content-based subjects and GP or KI in the same sitting, a pass in Project Work and an H1 contrasting subject, plus the MTL requirement.',
          source: 1,
        },
        {
          label: 'Selection and outcomes',
          text: 'Shortlisted applicants may undergo up to three stages: response essay, online cognitive test, and programme-specific interview or assessment centre. Interviews 2027-01-18 to 2027-06-08; outcomes by email February-July 2027.',
          source: 0,
        },
        {
          label: 'Acceptance and additional documents',
          text: 'Acceptance window 1: 2027-01-04 to 2027-05-24 for offers made before 24 May; window 2: 2027-06-01 to 2027-06-16 for offers made 1-16 June. Up to two additional documents may be uploaded from 2027-04-01 in a one-time submission.',
          source: 0,
        },
      ],
      docs: [
        { task: 'Submit one online full-time e-application by 2027-03-19 and pay the non-refundable application fee', source: 0 },
        { task: 'Choose up to four ranked programme choices; choices and ranking are final after submission', source: 0 },
        { task: 'Submit copies of all required supporting documents with the application', source: 0 },
        { task: 'Check A-Level eligibility for the sitting year: 2025 or after needs 2 H2 + GP same sitting + PW + MTL; 2024 or earlier needs GP/KI same sitting + PW + H1 contrasting subject + MTL', source: 1 },
        { task: 'Prepare for response essay, online cognitive test and programme-specific interview/assessment if shortlisted', source: 0 },
        { task: 'Upload up to two additional documents from 2027-04-01 if needed; only one submission is allowed', source: 0 },
      ],
    },
  ],
  IB: [
    {
      id: 'SIT',
      name: 'Singapore Institute of Technology',
      open: '2027-01-06',
      close: '2027-03-19',
      windowSource: 0,
      sources: [
        {
          title: 'SIT Undergraduate Admissions',
          url: 'https://www.singaporetech.edu.sg/admissions/undergraduate',
          checked,
          evidence:
            'AY2027 intake online application 6 January-19 March 2027; fee and supporting documents within 1 week after admission deadline; interviews mid-February to mid-May (Health Sciences 23 March-24 April); outcomes mid-April to mid-May; acceptance 24 May; appeal 25 May-2 June; matriculation June 2027; FYE end-August 2027.',
        },
        {
          title: 'SIT International Baccalaureate Requirements',
          url: 'https://www.singaporetech.edu.sg/admissions/undergraduate/requirements/international-baccalaureate',
          checked,
          evidence:
            'Requires IB Diploma with grade 5 in at least two HL and one SL subjects. May 2027 IB candidates may apply with forecasted results before the 19 March 2027 closing date and provide actual results upon release in July during Appeals; earlier IB candidates must apply with actual results by 19 March 2027 and authorise IB to release transcripts to SIT.',
        },
      ],
      facts: [
        {
          label: 'AY2027/28 IB application window',
          text: 'Online application 2027-01-06 to 2027-03-19; fee and supporting documents due within 1 week after the admission deadline.',
          source: 0,
        },
        {
          label: 'IB academic requirement',
          text: 'Obtain the IB Diploma with a grade 5 in at least two Higher Level and one Standard Level subjects; MTL requirement and programme-specific requirements also apply.',
          source: 1,
        },
        {
          label: 'May 2027 IB session exception',
          text: 'Students sitting the May 2027 IB exams may submit forecasted results before the 2027-03-19 closing date and provide actual IB results upon release in July during Appeals. Students who sat earlier IB exams must apply with actual IB Diploma results by 2027-03-19.',
          source: 1,
        },
        {
          label: 'Transcript authorisation',
          text: 'After applying, IB candidates must authorise the IB to release their transcripts to SIT upon receiving actual results; this can be done through the school IB coordinator.',
          source: 1,
        },
        {
          label: 'Key selection and outcome dates',
          text: 'Interviews mid-February to mid-May 2027 (Health Sciences Admission Exercise 2027-03-23 to 2027-04-24); offers mid-April to mid-May; acceptance 2027-05-24; appeal 2027-05-25 to 2027-06-02.',
          source: 0,
        },
      ],
      docs: [
        { task: 'Submit online application by 2027-03-19 and rank up to 5 programme choices in preference order', source: 0 },
        { task: 'Prepare a personal statement covering passion, aptitude, relevant experience, awards and memberships', source: 0 },
        { task: 'May 2027 IB candidates: submit forecasted results by 2027-03-19 and provide actual results upon release in July during Appeals', source: 1 },
        { task: 'Earlier IB candidates: submit actual IB Diploma results by 2027-03-19 and authorise IB to release transcripts to SIT', source: 1 },
        { task: 'Pay application fee and upload supporting documents online within 1 week after 2027-03-19', source: 0 },
        { task: 'Prepare for programme interview/screening and any required portfolio, essay or written/technical test', source: 0 },
      ],
    },
    {
      id: 'SUTD',
      name: 'Singapore University of Technology and Design',
      open: '2027-01-04',
      close: '2027-03-05',
      windowSource: 0,
      sources: [
        {
          title: 'SUTD International Baccalaureate Diploma (Singapore) Application Timeline',
          url: 'https://www.sutd.edu.sg/admissions/undergraduate/international-baccalaureate-diploma-singapore/application-timeline',
          checked,
          evidence:
            'For IB Diploma applicants from ACS (Independent), St Joseph’s Institution, SOTA and Singapore Sports School, AY2027 application period is 4 January-5 March 2027; shortlisted applicants notified latest by end April; outcome email by mid-May; accept by deadline in offer letter.',
        },
        {
          title: 'SUTD International Baccalaureate Diploma (Singapore) Criteria for Admission',
          url: 'https://www.sutd.edu.sg/admissions/undergraduate/international-baccalaureate-diploma-singapore/criteria-for-admission/',
          checked,
          evidence:
            'Requires good passes in at least three HL and one SL subjects plus TOK; HL Mathematics and a Science subject recommended; applicants must authorise IBO to release IB transcripts to SUTD. MTL requirement applies, and applicants not from the four named Singapore schools use the International IB route.',
        },
        {
          title: 'SUTD International Baccalaureate Diploma (International) Criteria for Admission',
          url: 'https://www.sutd.edu.sg/admissions/undergraduate/international-baccalaureate-diploma-international/criteria-for-admission/',
          checked,
          evidence:
            'For international schools in Singapore or outside Singapore: May-session applicants may apply with school-attested predicted results; shortlisted applicants may be invited to SUTD University Entrance Examination for early consideration. Those applying with predicted results must submit actual IB results within 3 days following the official release date in July.',
        },
        { title:'SUTD International IB timeline',url:'https://www.sutd.edu.sg/admissions/undergraduate/international-baccalaureate-diploma-international/application-timeline/',checked,evidence:'January 4 to March 5, 2027, for the international IB route.' },
      ],
      facts: [
        {
          label: 'International IB application window',
          text: 'International IB applicants also apply from 4 January to 5 March 2027. Check requirements for your school and session.',
          source: 3,
        },
        {
          label: 'AY2027/28 Singapore IB application window',
          text: 'For IB Diploma students from ACS (Independent), St Joseph’s Institution, SOTA and Singapore Sports School: 2027-01-04 to 2027-03-05.',
          source: 0,
        },
        {
          label: 'Singapore IB academic requirement',
          text: 'Good passes in at least three Higher Level and one Standard Level subjects plus Theory of Knowledge. Higher Level Mathematics and a Science subject are recommended but not compulsory; MTL requirement applies.',
          source: 1,
        },
        {
          label: 'IB transcript authorisation',
          text: 'Applicants must authorise the International Baccalaureate Organisation to release their IB transcripts to SUTD through their school Diploma Programme coordinator.',
          source: 1,
        },
        {
          label: 'May-session exception on SUTD International IB route',
          text: 'On the separate International IB page for international schools in Singapore or outside Singapore, May-session applicants may use predicted results; shortlisted applicants may sit the SUTD University Entrance Examination for early consideration, and actual IB results are due within 3 days after the official July release. The Singapore-school IB page did not state a separate May-session deadline.',
          source: 2,
        },
        {
          label: 'Selection and outcome dates',
          text: 'Selected applicants attend an in-person or online conversation, notified latest by end April 2027; outcome email by mid-May 2027; acceptance deadline is in the offer letter.',
          source: 0,
        },
      ],
      docs: [
        { task: 'Submit one online application during 2027-01-04 to 2027-03-05; duplicate applications are not processed', source: 0 },
        { task: 'Check three HL and one SL passes plus TOK meet the Singapore IB admission requirements', source: 1 },
        { task: 'Authorise IBO to release IB transcripts to SUTD through the school IB coordinator', source: 1 },
        { task: 'Respond to a conversation with SUTD faculty/leader if selected, notified latest by end April 2027', source: 0 },
        { task: 'Check outcome email by mid-May 2027 and accept by the deadline stated in the offer letter', source: 0 },
        { task: 'If applying through the International IB route with May predicted results: prepare for possible UEE and submit actual IB results within 3 days after the official July release', source: 2 },
      ],
    },
    {
      id: 'SUSS',
      name: 'Singapore University of Social Sciences',
      open: '2026-11-19',
      close: '2027-03-19',
      windowSource: 0,
      sources: [
        {
          title: 'SUSS Full-time Undergraduate Application Guide',
          url: 'https://www.suss.edu.sg/admissions/application-process/how-to-apply/full-time-undergraduate-application-guide',
          checked,
          evidence:
            'AY2027 full-time e-application 19 November 2026-19 March 2027; one intake a year; interviews 18 January-8 June 2027; outcomes February-July 2027; appeal 1 April-28 May 2027; acceptance windows 4 January-24 May and 1 June-16 June 2027; matriculation 14 June-23 July 2027; orientation 31 July; Semester 1 starts 10 August 2027.',
        },
        {
          title: 'SUSS Full-time Undergraduate Admission Criteria',
          url: 'https://www.suss.edu.sg/admissions/application-process/eligibility/full-time-undergraduate-admission-criteria',
          checked,
          evidence:
            'IB Diploma from an IB School; applicants must authorise IB to release transcripts to SUSS (institution code N038458). MTL requirement includes pass in SL/HL MTL A Literature, MTL A Language and Literature, or Language B MTL; IB SL Language ab initio does not meet the requirement. Shortlisted applicants may undergo up to three assessment stages.',
        },
        {
          title: 'SUSS Full-time Undergraduate Document Checklist',
          url: 'https://www.suss.edu.sg/docs/default-source/dept_s-r-a/ftug-checklist.pdf?sfvrsn=300ecd65_9',
          checked,
          evidence:
            'Official checklist states IB applicants may submit predicted scores issued by their school if they have not received the official result or have yet to take the final exam; an IB official transcript or school-attested IB Results Summary is also listed.',
        },
      ],
      facts: [
        {
          label: 'AY2027/28 IB application window',
          text: 'Full-time e-application 2026-11-19 to 2027-03-19; one full-time intake a year, with matriculation 2027-06-14 to 2027-07-23 and Semester 1 starting 2027-08-10.',
          source: 0,
        },
        {
          label: 'IB academic requirement',
          text: 'IB Diploma from an IB School. Applicants must authorise the International Baccalaureate to release their IB transcripts to SUSS; the SUSS institution code is N038458.',
          source: 1,
        },
        {
          label: 'IB May-session prediction exception',
          text: 'IB applicants may submit predicted scores issued by their school if they have not received the official result or have yet to take the final exam. The official checklist also lists an IB official transcript or school-attested IB Results Summary; no separate SUSS deadline for submitting actual May 2027 results was identified on the fetched pages.',
          source: 2,
        },
        {
          label: 'IB MTL requirement',
          text: 'A pass in SL/HL MTL A Literature, MTL A Language and Literature, or Language B MTL. IB SL Language ab initio or IGCSE MTL First Language does not meet the requirement.',
          source: 1,
        },
        {
          label: 'Selection and acceptance dates',
          text: 'Shortlisted applicants may undergo up to three stages: response essay, online cognitive test, and programme-specific interview or assessment centre. Interviews 2027-01-18 to 2027-06-08; outcomes by email February-July 2027; acceptance windows 2027-01-04 to 2027-05-24 and 2027-06-01 to 2027-06-16.',
          source: 0,
        },
      ],
      docs: [
        { task: 'Submit one online full-time e-application by 2027-03-19 and pay the non-refundable application fee', source: 0 },
        { task: 'Choose up to four ranked programme choices; choices and ranking are final after submission', source: 0 },
        { task: 'Submit IB transcript documents; predicted scores may be used if official results are not yet received or the final exam has not been taken', source: 2 },
        { task: 'Authorise IB to release transcripts to SUSS using institution code N038458', source: 1 },
        { task: 'Check MTL requirement: pass in SL/HL MTL A Literature, MTL A Language and Literature, or Language B MTL; SL ab initio does not qualify', source: 1 },
        { task: 'Prepare for response essay, online cognitive test and programme-specific interview/assessment if shortlisted', source: 0 },
        { task: 'Upload up to two additional documents from 2027-04-01 if needed; only one submission is allowed', source: 0 },
      ],
    },
  ],
}
