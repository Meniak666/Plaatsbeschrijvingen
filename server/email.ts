import { Resend } from 'resend';

let connectionSettings: any;

async function getCredentials() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=resend',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  if (!connectionSettings || (!connectionSettings.settings.api_key)) {
    throw new Error('Resend not connected');
  }
  return {apiKey: connectionSettings.settings.api_key, fromEmail: connectionSettings.settings.from_email};
}

export async function getUncachableResendClient() {
  const credentials = await getCredentials();
  return {
    client: new Resend(credentials.apiKey),
    fromEmail: credentials.fromEmail || connectionSettings.settings.from_email
  };
}

export async function sendUserInvitationEmail(to: string, userName: string, tempPassword: string) {
  try {
    const { client, fromEmail } = await getUncachableResendClient();
    
    // Log email configuration for debugging
    console.log('[EMAIL] Sending invitation email:');
    console.log(`  From: ${fromEmail}`);
    console.log(`  To: ${to}`);
    console.log(`  User: ${userName}`);
    
    const appUrl = process.env.REPL_SLUG 
      ? `https://${process.env.REPL_SLUG}.${process.env.REPL_OWNER}.repl.co`
      : 'http://localhost:5000';

    const result = await client.emails.send({
      from: fromEmail,
      to,
      subject: 'Welcome to SafetyPro - Your Account Has Been Created',
      html: `
      <!DOCTYPE html>
      <html xmlns="http://www.w3.org/1999/xhtml">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <meta http-equiv="X-UA-Compatible" content="IE=edge">
        <title>Welcome to SafetyPro</title>
      </head>
      <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f4f4f4;">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f4f4f4;">
          <tr>
            <td align="center" style="padding: 20px 0;">
              <table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; width: 100%; background-color: #ffffff;">
                <tr>
                  <td style="background-color: #1c64f2; color: #ffffff; padding: 30px; text-align: center;">
                    <h1 style="margin: 0; font-size: 28px;">Welcome to SafetyPro</h1>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 30px;">
                    <p style="margin: 0 0 15px; font-size: 16px; line-height: 1.6; color: #333;">Hello <strong>${userName}</strong>,</p>
                    <p style="margin: 0 0 15px; font-size: 16px; line-height: 1.6; color: #333;">Your SafetyPro account has been created. You can now access the client safety survey management system.</p>
                    
                    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 20px 0; background-color: #f9f9f9; border-left: 4px solid #1c64f2;">
                      <tr>
                        <td style="padding: 20px;">
                          <h3 style="margin: 0 0 15px; font-size: 18px; color: #333;">Your Login Credentials:</h3>
                          <p style="margin: 0 0 10px; font-size: 14px; color: #333;"><strong>Email:</strong> ${to}</p>
                          <p style="margin: 0; font-size: 14px; color: #333;"><strong>Temporary Password:</strong> ${tempPassword}</p>
                        </td>
                      </tr>
                    </table>
                    
                    <p style="margin: 0 0 20px; font-size: 16px; line-height: 1.6; color: #333;">Please log in and change your password as soon as possible for security purposes.</p>
                    
                    <table width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td align="center" style="padding: 20px 0;">
                          <a href="${appUrl}" style="display: inline-block; background-color: #1c64f2; color: #ffffff; padding: 14px 30px; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: bold;">Log In to SafetyPro</a>
                        </td>
                      </tr>
                    </table>
                    
                    <p style="margin: 0; font-size: 14px; line-height: 1.6; color: #666;">If you have any questions or need assistance, please contact your system administrator.</p>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 20px; text-align: center; background-color: #f9f9f9; border-top: 1px solid #e0e0e0;">
                    <p style="margin: 0; font-size: 12px; color: #666;">This is an automated message from SafetyPro. Please do not reply to this email.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `
    });

    // Log successful send
    if (result.error) {
      console.error('[EMAIL] Resend API error:', result.error);
      throw new Error(`Email sending failed: ${JSON.stringify(result.error)}`);
    }
    
    console.log('[EMAIL] Invitation email sent successfully');
    console.log(`  Email ID: ${result.data?.id}`);
    
    return result;
  } catch (error: any) {
    // Log detailed error information
    console.error('[EMAIL] Failed to send invitation email:');
    console.error(`  Error type: ${error.constructor.name}`);
    console.error(`  Error message: ${error.message}`);
    
    if (error.message?.includes('Resend not connected')) {
      throw new Error('Resend integration not configured. Please check your Resend connection settings.');
    }
    
    if (error.message?.includes('not authorized')) {
      throw new Error('Email domain not authorized. Please verify your domain in Resend or use onboarding@resend.dev for testing.');
    }
    
    // Re-throw with more context
    throw error;
  }
}

export async function sendPasswordResetEmail(to: string, userName: string, resetUrl: string) {
  try {
    const { client, fromEmail } = await getUncachableResendClient();
    
    console.log('[EMAIL] Sending password reset email:');
    console.log(`  From: ${fromEmail}`);
    console.log(`  To: ${to}`);
    console.log(`  User: ${userName}`);
    
    const result = await client.emails.send({
      from: fromEmail,
      to,
      subject: 'Reset Your SafetyPro Password',
      html: `
      <!DOCTYPE html>
      <html xmlns="http://www.w3.org/1999/xhtml">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <meta http-equiv="X-UA-Compatible" content="IE=edge">
        <title>Reset Your Password</title>
      </head>
      <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f4f4f4;">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f4f4f4;">
          <tr>
            <td align="center" style="padding: 20px 0;">
              <table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; width: 100%; background-color: #ffffff;">
                <tr>
                  <td style="background-color: #1c64f2; color: #ffffff; padding: 30px; text-align: center;">
                    <h1 style="margin: 0; font-size: 28px;">Reset Your Password</h1>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 30px;">
                    <p style="margin: 0 0 15px; font-size: 16px; line-height: 1.6; color: #333;">Hello <strong>${userName}</strong>,</p>
                    <p style="margin: 0 0 15px; font-size: 16px; line-height: 1.6; color: #333;">We received a request to reset your SafetyPro password. Click the button below to choose a new password:</p>
                    
                    <table width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td align="center" style="padding: 30px 0;">
                          <a href="${resetUrl}" style="display: inline-block; background-color: #1c64f2; color: #ffffff; padding: 14px 30px; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: bold;">Reset Password</a>
                        </td>
                      </tr>
                    </table>
                    
                    <p style="margin: 0 0 15px; font-size: 16px; line-height: 1.6; color: #333;">This link will expire in 24 hours for security purposes.</p>
                    
                    <p style="margin: 0 0 15px; font-size: 14px; line-height: 1.6; color: #666;">If you didn't request this password reset, you can safely ignore this email. Your password will not be changed.</p>
                    
                    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 20px 0; background-color: #f9f9f9; border-left: 4px solid #fbbf24;">
                      <tr>
                        <td style="padding: 15px;">
                          <p style="margin: 0; font-size: 14px; color: #666;">If the button above doesn't work, copy and paste this link into your browser:</p>
                          <p style="margin: 10px 0 0; font-size: 12px; color: #1c64f2; word-break: break-all;">${resetUrl}</p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 20px; text-align: center; background-color: #f9f9f9; border-top: 1px solid #e0e0e0;">
                    <p style="margin: 0; font-size: 12px; color: #666;">This is an automated message from SafetyPro. Please do not reply to this email.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `
    });

    if (result.error) {
      console.error('[EMAIL] Resend API error:', result.error);
      throw new Error(`Email sending failed: ${JSON.stringify(result.error)}`);
    }
    
    console.log('[EMAIL] Password reset email sent successfully');
    console.log(`  Email ID: ${result.data?.id}`);
    
    return result;
  } catch (error: any) {
    console.error('[EMAIL] Failed to send password reset email:');
    console.error(`  Error message: ${error.message}`);
    throw error;
  }
}

export async function sendPasswordSetupEmail(to: string, userName: string, setupUrl: string) {
  try {
    const { client, fromEmail } = await getUncachableResendClient();
    
    console.log('[EMAIL] Sending password setup email:');
    console.log(`  From: ${fromEmail}`);
    console.log(`  To: ${to}`);
    console.log(`  User: ${userName}`);
    
    const result = await client.emails.send({
      from: fromEmail,
      to,
      subject: 'Welcome to SafetyPro - Set Up Your Password',
      html: `
      <!DOCTYPE html>
      <html xmlns="http://www.w3.org/1999/xhtml">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <meta http-equiv="X-UA-Compatible" content="IE=edge">
        <title>Welcome to SafetyPro</title>
      </head>
      <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f4f4f4;">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f4f4f4;">
          <tr>
            <td align="center" style="padding: 20px 0;">
              <table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; width: 100%; background-color: #ffffff;">
                <tr>
                  <td style="background-color: #1c64f2; color: #ffffff; padding: 30px; text-align: center;">
                    <h1 style="margin: 0; font-size: 28px;">Welcome to SafetyPro</h1>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 30px;">
                    <p style="margin: 0 0 15px; font-size: 16px; line-height: 1.6; color: #333;">Hello <strong>${userName}</strong>,</p>
                    <p style="margin: 0 0 15px; font-size: 16px; line-height: 1.6; color: #333;">Your SafetyPro account has been created! To get started, please set up your password by clicking the button below:</p>
                    
                    <table width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td align="center" style="padding: 30px 0;">
                          <a href="${setupUrl}" style="display: inline-block; background-color: #1c64f2; color: #ffffff; padding: 14px 30px; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: bold;">Set Up Password</a>
                        </td>
                      </tr>
                    </table>
                    
                    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 20px 0; background-color: #f9f9f9; border-left: 4px solid #1c64f2;">
                      <tr>
                        <td style="padding: 20px;">
                          <h3 style="margin: 0 0 15px; font-size: 18px; color: #333;">Your Account Details:</h3>
                          <p style="margin: 0; font-size: 14px; color: #333;"><strong>Email:</strong> ${to}</p>
                        </td>
                      </tr>
                    </table>
                    
                    <p style="margin: 0 0 15px; font-size: 16px; line-height: 1.6; color: #333;">This link will expire in 24 hours for security purposes.</p>
                    
                    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 20px 0; background-color: #f9f9f9; border-left: 4px solid #10b981;">
                      <tr>
                        <td style="padding: 15px;">
                          <p style="margin: 0; font-size: 14px; color: #666;">If the button above doesn't work, copy and paste this link into your browser:</p>
                          <p style="margin: 10px 0 0; font-size: 12px; color: #1c64f2; word-break: break-all;">${setupUrl}</p>
                        </td>
                      </tr>
                    </table>
                    
                    <p style="margin: 0; font-size: 14px; line-height: 1.6; color: #666;">If you have any questions or need assistance, please contact your system administrator.</p>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 20px; text-align: center; background-color: #f9f9f9; border-top: 1px solid #e0e0e0;">
                    <p style="margin: 0; font-size: 12px; color: #666;">This is an automated message from SafetyPro. Please do not reply to this email.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `
    });

    if (result.error) {
      console.error('[EMAIL] Resend API error:', result.error);
      throw new Error(`Email sending failed: ${JSON.stringify(result.error)}`);
    }
    
    console.log('[EMAIL] Password setup email sent successfully');
    console.log(`  Email ID: ${result.data?.id}`);
    
    return result;
  } catch (error: any) {
    console.error('[EMAIL] Failed to send password setup email:');
    console.error(`  Error message: ${error.message}`);
    throw error;
  }
}

export async function sendSurveyNotificationEmail(
  to: string,
  clientName: string,
  surveyDate: string,
  surveyScore: number,
  surveyId: string
) {
  const { client, fromEmail } = await getUncachableResendClient();
  
  const appUrl = process.env.REPL_SLUG 
    ? `https://${process.env.REPL_SLUG}.${process.env.REPL_OWNER}.repl.co`
    : 'http://localhost:5000';

  const scoreColor = surveyScore >= 0 ? '#10b981' : '#ef4444';
  
  const result = await client.emails.send({
    from: fromEmail,
    to,
    subject: `Safety Survey Completed - ${clientName}`,
    html: `
      <!DOCTYPE html>
      <html xmlns="http://www.w3.org/1999/xhtml">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <meta http-equiv="X-UA-Compatible" content="IE=edge">
        <title>Safety Survey Completed</title>
      </head>
      <body style="margin: 0; padding: 0; font-family: Arial, sans-serif; background-color: #f4f4f4;">
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f4f4f4;">
          <tr>
            <td align="center" style="padding: 20px 0;">
              <table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width: 600px; width: 100%; background-color: #ffffff;">
                <tr>
                  <td style="background-color: #1c64f2; color: #ffffff; padding: 30px; text-align: center;">
                    <h1 style="margin: 0; font-size: 28px;">Safety Survey Completed</h1>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 30px;">
                    <p style="margin: 0 0 20px; font-size: 16px; line-height: 1.6; color: #333;">A new safety survey has been completed for <strong>${clientName}</strong>.</p>
                    
                    <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 20px 0; background-color: #f9f9f9; border-left: 4px solid ${scoreColor};">
                      <tr>
                        <td style="padding: 30px; text-align: center;">
                          <p style="margin: 0 0 10px; font-size: 14px; color: #666;">Survey Score</p>
                          <p style="margin: 0 0 10px; font-size: 36px; font-weight: bold; color: ${scoreColor};">${surveyScore}%</p>
                          <p style="margin: 0; font-size: 12px; color: #666;">${surveyDate}</p>
                        </td>
                      </tr>
                    </table>
                    
                    <p style="margin: 0 0 20px; font-size: 16px; line-height: 1.6; color: #333;">Click the button below to view the complete survey details:</p>
                    
                    <table width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td align="center" style="padding: 20px 0;">
                          <a href="${appUrl}/surveys" style="display: inline-block; background-color: #1c64f2; color: #ffffff; padding: 14px 30px; text-decoration: none; border-radius: 6px; font-size: 16px; font-weight: bold;">View Survey Details</a>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 20px; text-align: center; background-color: #f9f9f9; border-top: 1px solid #e0e0e0;">
                    <p style="margin: 0; font-size: 12px; color: #666;">This is an automated notification from SafetyPro.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `
  });

  return result;
}

export async function sendCustomEmail(
  to: string,
  subject: string,
  htmlContent: string
) {
  const { client, fromEmail } = await getUncachableResendClient();
  
  const result = await client.emails.send({
    from: fromEmail,
    to,
    subject,
    html: htmlContent
  });

  return result;
}
