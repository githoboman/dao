const fs = require('fs');
const filePath = './tests/doaa.test.ts';
let content = fs.readFileSync(filePath, 'utf8');

// Fix all the data access patterns
content = content.replace(/const memberData = result\.value as any;\s+expect\(memberData\.data\["voting-power"\]\)/g, 
  'const memberData = (result.value as any).value.data;\n      expect(memberData["voting-power"])');

content = content.replace(/const stats = result\.value as any;\s+expect\(stats\.data\["total-members"\]\)/g,
  'const stats = (result.value as any).data;\n      expect(stats["total-members"])');

content = content.replace(/const proposalData = proposal\.value as any;\s+expect\(proposalData\.data\.title\)/g,
  'const proposalData = (proposal.value as any).value.data;\n      expect(proposalData.title)');

content = content.replace(/const proposalData = proposal\.value as any;\s+expect\(proposalData\.data\["for-votes"\]\)/g,
  'const proposalData = (proposal.value as any).value.data;\n      expect(proposalData["for-votes"])');

content = content.replace(/const proposalData = result\.value as any;\s+expect\(proposalData\.data\["for-votes"\]\)/g,
  'const proposalData = (result.value as any).value.data;\n      expect(proposalData["for-votes"])');

content = content.replace(/const results = result\.value as any;\s+expect\(results\.data\["for-votes"\]\)/g,
  'const results = (result.value as any).data;\n      expect(results["for-votes"])');

content = content.replace(/const stats = result\.value as any;\s+expect\(stats\.data\["voting-power"\]\)/g,
  'const stats = (result.value as any).data;\n      expect(stats["voting-power"])');

content = content.replace(/const proposal = result\.value as any;\s+expect\(proposal\.data\["for-votes"\]\)/g,
  'const proposal = (result.value as any).value.data;\n      expect(proposal["for-votes"])');

fs.writeFileSync(filePath, content);
console.log('Tests fixed!');