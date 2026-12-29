window.SITE = {

  content: {
    about: "about.md",
    posts: [
      "nginx2root.md",  
      "apple-health-database-forensics.md",
      "cve-2013-3900-winverifytrust.md",
      "apple-ai-agents-full-disk-access.md"
    ],
    research: [
      "rusty-teams-prompt-injection-rce.md",
      "portainer-cross-environment-authz-bypass.md",
      "fuxa-scada-insecure-by-design.md"
    ]
  },
  handle: "avdibasic",
  name: "Tarik Avdibašić",
  role: "Penetration tester, red teamer, and security researcher specializing in OT/ICS assessments, hybrid identity (Active Directory & Entra ID), web applications, and internal/external engagements.",
  location: "Styria, Austria",
  github: "avdibasic",
  links: {
    github: "https://github.com/avdibasic",
    linkedin: "https://www.linkedin.com/in/tarik-avdibasic-a11647221/",
    email: "mailto:avdibasic@protonmail.com"
  },
  bio: [
    "Offensive Security Professional specializing in OT environments, Active Directory, internal networks, web applications, and red team engagements. I help enterprise clients strengthen their security posture across both IT and industrial control systems.",
    "Originally from Bosnia and Herzegovina and based in Austria since 2011, I transitioned from gastronomy into technology driven by a passion for software engineering and security. I hold a BSc in Business Software Development (FH Campus 02) and an MSc in IT and Mobile Security (FH Joanneum, 2024). My [master's thesis](https://epub.fh-joanneum.at/obvfhjhs/download/pdf/10569488) evaluated GPT-4 Turbo and GPT-4o for automated web application penetration testing, complemented by coursework in data science and AI. I am fluent in English, German, and BKS.",
    "In my client work, I simulate realistic attack chains, manually verify complex vulnerabilities, and deliver actionable remediation strategies for technical teams and executives. Beyond client engagements, I conduct OT vulnerability research with multiple disclosures pending CVE assignment and actively compete in CTFs, including a 1st place win in an international university competition focused on mobile forensics and analytics."
  ],
  focus: [
    "Industrial Infrastructure (OT / ICS)",
    "Active Directory",
    "Internal & External Infrastructure",
    "Public Attack Surface",
    "Web Application Security",
    "Exposure Mapping",
    "Network Security",
    "Network Segmentation Assessments",
    "Detection Validation (MITRE ATT&CK)",
    "Red Teaming",
    "AI Security",
    "Secure Code Review",
    "Social Engineering",
    "Security Awareness Training",
    "Physical Access"
  ],

  experience: [
    { role: "Penetration Tester", org: "Brightflare FlexCo", type: "Full-time", from: "Feb 2026", to: "Present", place: "Graz, Austria",
      tags: ["Industrial Infrastructure (OT / ICS)", "Active Directory", "Internal & External Infrastructure", "Web Application Security", "Network Security", "Detection Validation (MITRE ATT&CK)", "Red Teaming", "Secure Code Review", "Social Engineering", "Security Awareness Training", "Physical Access", "Security Research"],
      blurb: "Penetration testing and offensive security assessments for small and medium-sized enterprises (SMEs) and enterprise clients. The focus is penetration testing of web applications, internal and external infrastructure tests, network security assessments and Active Directory checks, involvement in larger full-scope red team engagements, and on-site OT pentests with physical assessments. Alongside client engagements I also conduct security research. Produced detailed reports and presented remediation to stakeholders." },
    { role: "Penetration Tester", org: "BearingPoint GmbH", from: "Apr 2025", to: "Feb 2026", place: "Graz, Austria",
      tags: ["Industrial Infrastructure (OT / ICS)", "Active Directory", "Internal & External Infrastructure", "Web Application Security", "Network Security", "Detection Validation (MITRE ATT&CK)", "Red Teaming", "Secure Code Review", "Social Engineering", "Security Awareness Training", "Physical Access"],
      blurb: "Penetration testing and offensive security assessments for small and medium-sized enterprises (SMEs) and enterprise clients. The focus was penetration testing of web applications, internal and external infrastructure tests, network security assessments and Active Directory checks, involvement in larger full-scope red team engagements, and on-site OT pentests with physical assessments. Produced detailed reports and presented remediation to stakeholders." },
    { role: "Penetration Tester", org: "Siemens AG", from: "Nov 2023", to: "Mar 2025", place: "Graz, Austria",
      tags: ["Software Security", "Hardware Security", "Industrial Protocol Fuzzing", "Reverse Engineering", "ICT Infrastructure Security"],
      blurb: "Product and infrastructure security testing across IT and OT. Testing Siemens hardware and software solutions with a focus on web and desktop application penetration testing, protocol testing across multiple industrial protocols like PROFINET, S7comm, OPC UA and Modbus, reverse engineering, as well as testing OT infrastructure in production halls on site." },
    { role: "Software Engineer", org: "GRINTEC GmbH", from: "Nov 2020", to: "Oct 2023", place: "Graz, Austria",
      tags: ["Full-Stack Software Engineer", "Test automation"],
      blurb: "Software engineer on web applications in the GIS domain. Built features, automated regression testing with Jenkins, Postman and Newman, and handled second and third level support. This engineering background is what I now use to read code and write findings developers can act on." }
  ],

  education: [
    { degree: "MSc IT & Mobile Security", org: "FH Joanneum", place: "Kapfenberg, Austria", from: "Feb 2023", to: "Oct 2024", note: "Average Grade 1.36",
      detail: "I started directly in the second semester after completing four bridging courses from the first. The programme centres on hands-on cyber security experience across both IT and mobile domains. Toward the end of my studies I represented our faculty's stand at the 2024 ICT conference in Vienna. My master's thesis evaluates and compares different AI models in their use for offensive security." },
    { degree: "MSc Data Science and Artificial Intelligence (first semester)", org: "FH Joanneum", place: "Graz, Austria", from: "Oct 2022", to: "Feb 2023", note: "Average Grade 1.66 · 22.5 ECTS",
      detail: "I attended only the first semester here, passing courses worth 22.5 ECTS, before deciding that my passion lay more in cybersecurity. The programme covers the development of artificial intelligence, statistics and the applied use of both in real-world settings." },
    { degree: "BSc Business Software Development", org: "FH Campus 02", place: "Graz, Austria", from: "Oct 2019", to: "Sep 2022", note: "Average Grade 1.60",
      detail: "A dual bachelor's programme. The first two semesters are full time, and from the third through the sixth semester it runs in a dual format that alternates between study and employment. Delivered in collaboration with FH JOANNEUM and TU Graz in the first year, it covers software engineering, business informatics, information technology and business administration, rounded out with project management, personality development and languages." }
  ],

  research_stops: [
    { title: "FUXA SCADA: insecure by design", org: "OT / ICS vulnerability research", from: "Nov 2026",
      slug: "fuxa-scada-insecure-by-design",
      blurb: "Vulnerability research into FUXA, an open source web SCADA and HMI system. A crafted project import or logo upload runs attacker JavaScript in the session, and from there reaches an attacker-controlled reverse shell on the server." },
    { title: "Exploiting an Authorization Bypass in Portainer Stack Migration", org: "Container management vulnerability research", from: "Dec 2026",
      // hangs on the server room wall next to the television with the write-up
      advisory: { id: "GHSA-26rq-47jh-jrgv", title: "Authorization bypass in Portainer", org: "Proof of concept repository on GitHub", severity: "Moderate, CVSS 6.4", repo: "https://github.com/avdibasic/GHSA-26rq-47jh-jrgv", official: "https://github.com/portainer/portainer/security/advisories/GHSA-26rq-47jh-jrgv",
        blurb: "Cross-environment authorization bypass in Portainer stack migration. A user with rights on one environment could deploy a stack onto any other environment in the instance. The repository holds a harmless proof of concept.",
        facts: [["Severity", "Moderate, CVSS 6.4"], ["Affected", "2.21.4 to 2.45.4 and 3.0.0 to 3.1"], ["Fixed in", "2.45.5 LTS and 3.2.0 Business Edition"]] },
      slug: "portainer-cross-environment-authz-bypass",
      blurb: "A cross-environment authorization bypass in Portainer stack migration. The migrate handler authorized the source environment but not the target, so a low-privilege user could deploy a workload into an environment they were never granted. Reported and fixed (GHSA-26rq-47jh-jrgv)." },
    { title: "Prompt injection in Rusty Teams", org: "AI agent security research", from: "Dec 2026",
      slug: "rusty-teams-prompt-injection-rce",
      blurb: "Prompt injection into a delegated coding agent. A nested closing tag escapes the data fence Rusty Teams wraps around Teams messages, so a remote message becomes code execution as the victim." }
  ],

  certs: [
    { name: "OffSec Certified Professional+", short: "OSCP+", issuer: "OffSec", issued: "Aug 2026", expires: "Aug 2029", group: "offensive",
      url: "https://credentials.offsec.com/ec755f36-f5b0-408e-945d-dddb12a0926f",
      learned: "OffSec's hands-on penetration testing certification. The course covers manual exploitation of Linux and Windows hosts, web application attacks, privilege escalation, network pivoting and Active Directory exploitation. The exam is a rigorous 24-hour practical test requiring the compromise of three standalone black-box servers and a full Active Directory domain starting from low-privilege credentials on one machine, followed by a professional report written under time pressure, which I completed in 12 hours." },
    { name: "OffSec Certified Professional", short: "OSCP", issuer: "OffSec", issued: "Aug 2026", group: "offensive",
      url: "https://credentials.offsec.com/e6c387fc-13c7-4ec9-8db2-78c733c372a4",
      learned: "OffSec's hands-on penetration testing certification. The course covers manual exploitation of Linux and Windows hosts, web application attacks, privilege escalation, network pivoting and Active Directory exploitation. The exam is a rigorous 24-hour practical test requiring the compromise of three standalone black-box servers and a full Active Directory domain starting from low-privilege credentials on one machine, followed by a professional report written under time pressure, which I completed in 12 hours." },
    { name: "OffSec Wireless Professional", short: "OSWP", issuer: "OffSec", issued: "Sep 2026", id: "OS-BWA-437700", group: "offensive",
      url: "https://credentials.offsec.com/3895b8f4-bdcb-43b1-81af-b2d15f859bc2#acc.AkdNbqlc",
      learned: "OffSec's hands-on penetration testing certification. The course covers hands-on wireless penetration testing, including capturing and cracking WPA/WPA2 handshakes, rogue AP deployment, and abusing common Wi-Fi misconfigurations. The certification requires passing a practical exam to compromise three enterprise Wi-Fi networks under time pressure, which I completed in just 90 minutes." },
    { name: "Software Supply Chain Security for Red Teamers", short: "SSC-RT", issuer: "SpecterOps", issued: "Oct 2026", id: "2jhc7r77e3uw", group: "offensive",
      url: "https://verify.skilljar.com/c/2jhc7r77e3uw",
      learned: "SpecterOps training on software supply chain attacks from a red team view. CI/CD pipelines, build systems, package registries and the trust relationships between them." },
    { name: "Kubernetes for Red Teamers", short: "K8S-RT", issuer: "SpecterOps", issued: "Oct 2026", id: "ydsi2u45c7ru", group: "offensive",
      url: "https://verify.skilljar.com/c/ydsi2u45c7ru",
      learned: "SpecterOps training on attacking Kubernetes. Workloads, RBAC, service account tokens and the paths that turn a single pod into control of the whole cluster." },
    { name: "OT Security Expert", short: "OOSE", issuer: "OPSWAT Academy", issued: "Oct 2026", expires: "Oct 2027", id: "-hpzPC4GrQ", group: "offensive",
      url: "https://learn.opswatacademy.com/certificate/-hpzPC4GrQ",
      learned: "OPSWAT's OT security track. A deep dive into the Purdue reference model and the IEC 62443 standard, covering OT network segmentation with zones and conduits, and the higher-level security considerations that set operational technology apart from IT." },
    { name: "DLL Hijacking: A New Spin on Proxying your Shellcode", short: "DLL", issuer: "Black Hills Information Security", issued: "Oct 2024", group: "other",
      url: "https://www.credential.net/fa1a020e-39cb-49c1-8e94-c11e855dd8eb",
      learned: "A Black Hills deep dive into DLL hijacking and using it to proxy shellcode execution, a practical defense-evasion technique." },
    { name: "Certified Professional for Software Architecture, Foundation Level", short: "CPSA-F", issuer: "iSAQB", issued: "Feb 2025", id: "2503-CPSAFL-250205120-DE", group: "engineering",
      url: "https://www.certible.com/de/verify/e4d47c80c935319060d016e7bf0acc94/",
      learned: "iSAQB foundation in software architecture. Structures, patterns, quality attributes and how to document and justify design decisions." },
    { name: "Container-Virtualisierung mit Docker-Grundlagen", short: "DOCKER", issuer: "tecTrain GmbH", issued: "Nov 2022", group: "other",
      learned: "Fundamentals of container virtualization with Docker. Images, containers, volumes and container networking." },
    { name: "ISTQB Certified Tester Foundation Level", short: "CTFL", issuer: "Certible", issued: "Sep 2021", id: "df789079c120abfc2ab7435fb0f0b597", group: "engineering",
      url: "https://www.certible.com/de/verify/?id=df789079c120abfc2ab7435fb0f0b597",
      learned: "ISTQB foundation in software testing. Test design techniques, test levels and the overall testing process." },
    { name: "EXIN Agile Scrum Product Owner", short: "ASPO", issuer: "EXIN", issued: "Aug 2021", id: "6402249.20819205", group: "management",
      url: "https://www.exin.com/certificate-authentication/",
      learned: "EXIN Agile Scrum Product Owner. Backlog management, prioritisation and the product owner's role within a Scrum team." }
  ],

  posts: [],

  research: [
    { title: "OT / ICS vulnerability research — CVEs pending", area: "OT / ICS", status: "disclosure pending", year: "2026",
      summary: "Multiple vulnerabilities reported and awaiting CVE assignment. Writeups and proof-of-concepts will land in the repository once the vendors have fixed them.",
      url: "https://github.com/avdibasic" }
  ],

  pinnedRepos: [
    { name: "KulinOne", description: "Offensive Security Platform, in the making.", status: "in progress", private: true }
  ],

  // The boards in the game that say what I do in each room.
  // Every point is [short line on the screen, full sentence when it is opened].
  duties: [
    { room: "lobby", title: "External attack surface", sub: "What I check from the internet",
      points: [
        ["Find exposed IPs and services", "I map the public IP addresses, domains, open ports and services that belong to the company, including the forgotten ones."],
        ["Search for leaked credentials", "I check whether company logins show up in known data leaks and, if agreed, whether they still work."],
        ["Spot vulnerable and unpatched systems", "I look for outdated software and known vulnerabilities on systems that anyone can reach."],
        ["Test remote access and login pages", "I check VPN gateways, mail, remote desktops and admin panels for weak passwords, default logins and missing MFA."],
        ["Check cloud and DNS exposure", "I look for open storage, exposed test systems and subdomains that someone else could take over."],
        ["Show how far an attacker gets", "I verify findings by hand and show what someone could reach from the internet."]
      ],
      tools: ["Nmap", "Nuclei", "Ffuf", "Testssl.sh"] },
    { room: "office", title: "Internal and AD pentests", sub: "What I do in an office network",
      points: [
        ["Map hosts, services and misconfigurations", "I identify live hosts, services, versions and misconfigurations across everything in scope, inside the network and from the outside."],
        ["Test Active Directory", "I check Active Directory for the paths that lead from a normal user to more rights."],
        ["Test Entra ID", "I check cloud identities, roles, app permissions and Conditional Access, and whether an attacker can move between Active Directory and Entra ID."],
        ["Escalate and move laterally", "I escalate privileges and work toward the agreed objective, such as Domain Admin or Tier 0, and document every step."],
        ["Red teaming and social engineering", "In larger full-scope engagements this includes social engineering, physical access and checking what gets detected, mapped to MITRE ATT&CK."],
        ["Report, present, retest", "Findings come with impact, evidence and reproducible steps. I present the remediation and retest once fixes are in place."]
      ],
      tools: ["BloodHound", "Certipy", "Impacket", "NetExec", "Responder", "PingCastle"] },
    { room: "office", title: "Web application pentests", sub: "What I do with web applications",
      points: [
        ["Test web applications by hand", "Tools find the easy part. I verify complex vulnerabilities manually and simulate realistic attack chains."],
        ["Check logins, roles and permissions", "I test whether one user can reach what belongs to another. My Portainer research is a real case of that kind of authorization bypass."],
        ["Look for injection and unsafe input", "I follow untrusted input to where it is used. In my FUXA research, a crafted project file ran attacker JavaScript in the session."],
        ["Review the source code", "Secure code review draws on my years as a full-stack software engineer."],
        ["Write findings developers can act on", "Each finding explains the cause, shows how to reproduce it and says how to fix it."]
      ],
      tools: ["Burp Suite Pro", "Ffuf", "Nuclei", "Sqlmap", "Jwt_tool", "Testssl.sh"],
      read: "portainer-cross-environment-authz-bypass", readLabel: "Read the Portainer write-up" },
    { room: "server", title: "Servers and network", sub: "What I do in a server room",
      points: [
        ["Test servers and network services", "Infrastructure tests of the servers and services that everything else depends on."],
        ["Assess network segmentation", "I check whether networks that should be separate really are."],
        ["Escalate on Windows and Linux", "From a first foothold I look for privilege escalation and exposed credentials on both systems."],
        ["Test containers and Kubernetes", "I look at container platforms and clusters, backed by the Kubernetes for Red Teamers certification and my Portainer research."],
        ["Check physical access", "Some engagements include testing whether someone can simply walk up to the hardware."]
      ],
      tools: ["Nmap", "Ligolo-ng", "LinPEAS", "WinPEAS", "Kube-hunter", "Peirates"] },
    { room: "ot", title: "OT pentests on site", sub: "What I do in a production hall",
      points: [
        ["Test on site in production halls", "On-site OT pentests with physical assessments and tests of OT infrastructure in production halls."],
        ["PROFINET, S7comm, OPC UA, Modbus", "I test OT services that are exposed through industrial protocols, from controllers to operator stations."],
        ["Assess segmentation around OT", "I check whether the plant network can be reached from networks that should not reach it."],
        ["Show the impact on production", "I test whether a real attacker could manipulate production and cause business impact."],
        ["Check asset management exposure", "I check whether asset management systems are exposed and what they reveal about the plant."],
        ["Reverse engineer industrial products", "Security testing of industrial hardware and software, including reverse engineering and protocol fuzzing."],
        ["Research SCADA and HMI software", "In my own time I look for vulnerabilities in the software that runs plants, such as FUXA."]
      ],
      tools: ["PROFINET", "S7comm", "OPC UA", "Modbus"],
      read: "fuxa-scada-insecure-by-design", readLabel: "Read the FUXA write-up" },
    { room: "core", title: "AI security", sub: "What I do with AI systems",
      points: [
        ["Test AI agents for prompt injection", "I check whether text from outside can take control of an agent that is supposed to treat it as data."],
        ["Follow it to real impact", "I check whether a message from another person can end in code execution on the victim's machine."],
        ["Test RAG and data poisoning", "I check whether planted documents or poisoned data can change the answers, and whether a RAG system hands out documents the user should not see."],
        ["Check tools, rights and output", "I look at what an agent can reach through its tools and API keys, and whether its output can trigger unsafe commands or injection in the application behind it."],
        ["Try jailbreaks and data leaks", "I try to get around the safety rules and to pull system prompts, secrets or other people's data out of the model."],
        ["Report it and get it fixed", "I report findings to the vendor or maintainer with steps to reproduce them and a way to fix them."],
        ["Study AI as a pentesting tool", "My master's thesis evaluated GPT-4 Turbo and GPT-4o for automated web application penetration testing."]
      ],
      tools: ["Prompt injection", "AI agents", "RAG", "Data poisoning"],
      read: "rusty-teams-prompt-injection-rce", readLabel: "Read the Rusty Teams write-up" }
  ],

  arsenal: [
    { area: "Active Directory", tools: ["BloodHound", "Certipy", "Coercer", "Impacket", "Kerbrute", "Ldapdomaindump", "NetExec", "PetitPotam", "PingCastle", "PowerView", "Rubeus", "Whisker"] },
    { area: "C2 & Shells", tools: ["AdaptixC2", "Havoc", "Penelope", "Sliver", "Weevely3"] },
    { area: "Cloud Native", tools: ["Kube-hunter", "Kubectl", "Peirates", "Trivy"] },
    { area: "Code & Build", tools: ["Bash", "Docker", "Go", "Python"] },
    { area: "Credentials", tools: ["DSInternals", "Hashcat", "John the Ripper", "LaZagne", "Mimikatz", "Pypykatz", "Snaffler"] },
    { area: "Privilege Escalation", tools: ["LinPEAS", "Linux-exploit-suggester", "PrivescCheck", "Pspy", "Seatbelt", "SharpUp", "WinPEAS"] },
    { area: "Recon & Pivoting", tools: ["Amass", "Chisel", "Inveigh", "Ligolo-ng", "Masscan", "Nmap", "Responder", "Socat"] },
    { area: "TLS & Services", tools: ["Securityheaders", "Ssh-audit", "Testssl.sh"] },
    { area: "Web", tools: ["Burp Suite Pro", "Dirbuster", "Dirsearch", "Feroxbuster", "Ffuf", "Gobuster", "Jwt_tool", "Nikto", "Nuclei", "Sqlmap", "WPScan"] },
    { area: "Wireless", tools: ["Aircrack-ng", "Hcxdumptool", "Kismet"] }
  ]
};
