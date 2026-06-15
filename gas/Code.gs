/**
 * Google Apps Script for Dogfooding Filter → Google Sheets
 *
 * セットアップ:
 * 1. https://script.google.com で新規プロジェクト
 * 2. このコードをコピペ
 * 3. デプロイ → 新しいデプロイ → ウェブアプリ
 *    - 実行: 自分 / アクセス: 全員
 * 4. URLをDogfooding FilterのGAS URLに貼り付け
 */

function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    var spreadsheetId = payload.spreadsheetId;
    var sheetName = payload.sheetName || 'Dogfooding_filtered';
    var headers = payload.headers;
    var data = payload.data;
    var hyperlinkCol = payload.hyperlinkCol;       // 0-indexed
    var checkboxCols = payload.checkboxCols || [];  // 0-indexed

    var ss = SpreadsheetApp.openById(spreadsheetId);

    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      sheet = ss.insertSheet(sheetName);
    } else {
      sheet.clear();
      sheet.getRange(1, 1, sheet.getMaxRows(), sheet.getMaxColumns()).clearDataValidations();
      // Remove existing conditional format rules
      sheet.setConditionalFormatRules([]);
    }

    var numCols = headers.length; // 10 columns (A-J)
    var numRows = data ? data.length : 0;

    // === Headers (monochrome) ===
    if (headers && headers.length > 0) {
      sheet.getRange(1, 1, 1, numCols).setValues([headers]);
      var headerRange = sheet.getRange(1, 1, 1, numCols);
      headerRange.setFontWeight('bold');
      headerRange.setBackground('#333333');
      headerRange.setFontColor('#ffffff');
      headerRange.setHorizontalAlignment('center');
    }

    // === Data rows ===
    if (numRows > 0) {
      sheet.getRange(2, 1, numRows, data[0].length).setValues(data);

      // HYPERLINK for ID column (C = index 2)
      if (hyperlinkCol !== undefined && hyperlinkCol !== null) {
        var col = hyperlinkCol + 1;
        for (var i = 0; i < numRows; i++) {
          var row = i + 2;
          var issueKey = data[i][hyperlinkCol];
          if (issueKey) {
            sheet.getRange(row, col).setFormula(
              '=HYPERLINK("https://manabie.atlassian.net/browse/' + issueKey + '","' + issueKey + '")'
            );
          }
        }
      }

      // Checkboxes (D=3, F=5, H=7, I=8)
      if (checkboxCols.length > 0) {
        var cbValidation = SpreadsheetApp.newDataValidation()
          .requireCheckbox()
          .build();
        for (var c = 0; c < checkboxCols.length; c++) {
          var colIdx = checkboxCols[c];
          var cbRange = sheet.getRange(2, colIdx + 1, numRows, 1);
          cbRange.setDataValidation(cbValidation);
          var falseVals = [];
          for (var r = 0; r < numRows; r++) { falseVals.push([false]); }
          cbRange.setValues(falseVals);
        }
      }
    }

    // === Borders ===
    var totalRows = numRows + 1;
    var fullRange = sheet.getRange(1, 1, totalRows, numCols);
    fullRange.setBorder(true, true, true, true, true, true);

    // === Conditional Formatting ===
    var rules = [];
    var dataRange = sheet.getRange(2, 1, Math.max(numRows, 1), numCols);

    // Rule 1: H列 (col 8) = FALSE → text #990000, bg #f4cccc
    var rule1 = SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=$H2=FALSE')
      .setBackground('#f4cccc')
      .setFontColor('#990000')
      .setRanges([dataRange])
      .build();
    rules.push(rule1);

    // Rule 2: H列 (col 8) = TRUE → text #bf9000, bg #fff2cc
    var rule2 = SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=$H2=TRUE')
      .setBackground('#fff2cc')
      .setFontColor('#bf9000')
      .setRanges([dataRange])
      .build();
    rules.push(rule2);

    // Rule 3: I列 (col 9) = TRUE → text #38761d, bg #d9ead3 (highest priority)
    var rule3 = SpreadsheetApp.newConditionalFormatRule()
      .whenFormulaSatisfied('=$I2=TRUE')
      .setBackground('#d9ead3')
      .setFontColor('#38761d')
      .setRanges([dataRange])
      .build();
    rules.push(rule3);

    // Rules are evaluated top-to-bottom; rule3 (I=TRUE) should override rule2 (H=TRUE)
    // Reverse so rule3 is first (highest priority)
    sheet.setConditionalFormatRules([rule3, rule2, rule1]);

    // === Freeze & resize ===
    sheet.setFrozenRows(1);
    for (var i = 1; i <= numCols; i++) {
      sheet.autoResizeColumn(i);
    }
    // Make Title column wider
    sheet.setColumnWidth(2, 400);

    return ContentService
      .createTextOutput(JSON.stringify({
        success: true,
        message: numRows + ' rows written to "' + sheetName + '"'
      }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (error) {
    return ContentService
      .createTextOutput(JSON.stringify({ success: false, error: error.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  return ContentService
    .createTextOutput('Dogfooding Filter GAS endpoint is running.')
    .setMimeType(ContentService.MimeType.TEXT);
}
