import Feedback from "../Modals/Feedback.js";
import nodemailer from "nodemailer";
import { getClientContext } from "./auth.js";

export const sendFeedback = async (req, res) => {
  try {
    const {
      feedback,
      url = "",
      userEmail = "",
      userName = "",
      userId = "",
      browser: clientBrowser = "",
      os: clientOs = "",
      deviceInfo = "",
      includeScreenshot = false,
    } = req.body;

    if (!feedback || !feedback.trim() || feedback.trim().length < 3) {
      return res.status(400).json({
        message: "Please provide valid feedback content (minimum 3 characters).",
      });
    }

    let clientCtx = {};
    try {
      clientCtx = await getClientContext(req);
    } catch (e) {
      clientCtx = {
        browser: clientBrowser || "Unknown",
        os: clientOs || "Unknown",
        clientIp: "127.0.0.1",
        deviceType: "Desktop",
      };
    }

    const browser = clientBrowser || clientCtx.browser || "Unknown Browser";
    const os = clientOs || clientCtx.os || "Unknown OS";
    const ip = clientCtx.clientIp || "127.0.0.1";
    const finalUserName = userName || (userEmail ? userEmail.split("@")[0] : "Anonymous User");

    // 1. Persist feedback record in MongoDB
    const feedbackDoc = new Feedback({
      userId: userId || "Anonymous",
      userEmail: userEmail || "",
      userName: finalUserName,
      feedback: feedback.trim(),
      url: url || "Web App",
      browser,
      os,
      deviceInfo: deviceInfo || `${clientCtx.deviceType || "Desktop"} (${os})`,
      ip,
      includeScreenshot: Boolean(includeScreenshot),
    });

    await feedbackDoc.save();

    // 2. Dispatch Email via Nodemailer to yourtubeentertainments@gmail.com
    const emailUser = process.env.EMAIL_USER || "yourtubeentertainments@gmail.com";
    const emailPass = process.env.EMAIL_PASS;
    const recipientEmail = "yourtubeentertainments@gmail.com";

    let emailSent = false;
    let emailError = null;

    if (emailUser && emailPass && emailPass !== "your_app_password") {
      try {
        const transporter = nodemailer.createTransport({
          service: "gmail",
          auth: {
            user: emailUser,
            pass: emailPass,
          },
        });

        const mailSubject = `[YourTube Feedback] From ${finalUserName} (${new Date().toLocaleDateString()})`;

        const mailHtml = `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 650px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; background-color: #ffffff; color: #1f2937;">
            <div style="border-bottom: 2px solid #ef4444; padding-bottom: 16px; margin-bottom: 20px;">
              <h2 style="margin: 0; color: #111827; font-size: 22px; font-weight: 700; display: flex; align-items: center; gap: 8px;">
                <span style="background-color: #ef4444; color: white; padding: 4px 10px; border-radius: 6px; font-size: 16px;">YourTube</span>
                User Feedback Received
              </h2>
            </div>

            <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 16px; margin-bottom: 24px;">
              <p style="margin: 0 0 10px 0; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #6b7280;">User Message:</p>
              <p style="margin: 0; font-size: 15px; line-height: 1.6; color: #111827; white-space: pre-wrap;">${feedback.trim()}</p>
            </div>

            <h3 style="font-size: 14px; font-weight: 600; color: #374151; margin: 0 0 12px 0; text-transform: uppercase; letter-spacing: 0.05em;">User & System Information</h3>
            <table style="width: 100%; border-collapse: collapse; font-size: 13px; margin-bottom: 24px;">
              <tbody>
                <tr style="border-bottom: 1px solid #f3f4f6;">
                  <td style="padding: 8px 0; color: #6b7280; width: 140px; font-weight: 500;">User Name:</td>
                  <td style="padding: 8px 0; color: #111827; font-weight: 600;">${finalUserName}</td>
                </tr>
                <tr style="border-bottom: 1px solid #f3f4f6;">
                  <td style="padding: 8px 0; color: #6b7280; font-weight: 500;">User Email:</td>
                  <td style="padding: 8px 0; color: #2563eb;">${userEmail || "Not logged in (Anonymous)"}</td>
                </tr>
                <tr style="border-bottom: 1px solid #f3f4f6;">
                  <td style="padding: 8px 0; color: #6b7280; font-weight: 500;">User ID:</td>
                  <td style="padding: 8px 0; color: #4b5563; font-family: monospace;">${userId || "Anonymous"}</td>
                </tr>
                <tr style="border-bottom: 1px solid #f3f4f6;">
                  <td style="padding: 8px 0; color: #6b7280; font-weight: 500;">Source Page URL:</td>
                  <td style="padding: 8px 0; color: #111827;"><a href="${url}" style="color: #2563eb; text-decoration: none;">${url || "N/A"}</a></td>
                </tr>
                <tr style="border-bottom: 1px solid #f3f4f6;">
                  <td style="padding: 8px 0; color: #6b7280; font-weight: 500;">Browser / OS:</td>
                  <td style="padding: 8px 0; color: #111827;">${browser} / ${os}</td>
                </tr>
                <tr style="border-bottom: 1px solid #f3f4f6;">
                  <td style="padding: 8px 0; color: #6b7280; font-weight: 500;">Device:</td>
                  <td style="padding: 8px 0; color: #111827;">${deviceInfo || clientCtx.deviceType || "Desktop"}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; color: #6b7280; font-weight: 500;">Timestamp:</td>
                  <td style="padding: 8px 0; color: #4b5563;">${new Date().toLocaleString()}</td>
                </tr>
              </tbody>
            </table>

            <div style="font-size: 11px; color: #9ca3af; text-align: center; border-top: 1px solid #e5e7eb; padding-top: 16px;">
              This feedback was sent directly from the YourTube Web Application.
            </div>
          </div>
        `;

        await transporter.sendMail({
          from: `"YourTube Feedback" <${emailUser}>`,
          to: recipientEmail,
          replyTo: userEmail || emailUser,
          subject: mailSubject,
          text: `Feedback from ${finalUserName} (${userEmail || "Anonymous"}):\n\n${feedback.trim()}\n\nURL: ${url}\nBrowser: ${browser}\nOS: ${os}\nTime: ${new Date().toLocaleString()}`,
          html: mailHtml,
        });

        emailSent = true;
        console.log(`[Feedback] Email successfully sent to ${recipientEmail}`);
      } catch (err) {
        console.error("[Feedback] Error sending email via Nodemailer:", err.message);
        emailError = err.message;
      }
    } else {
      console.warn("[Feedback] Nodemailer credentials not fully configured; recorded in database only.");
    }

    return res.status(200).json({
      message: "Thank you for your feedback! It has been successfully submitted.",
      feedbackId: feedbackDoc._id,
      emailSent,
      emailError,
    });
  } catch (error) {
    console.error("[Feedback] Server Error:", error);
    return res.status(500).json({
      message: "Failed to submit feedback. Please try again later.",
      error: error.message,
    });
  }
};

